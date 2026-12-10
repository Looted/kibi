import type { Dirent } from "node:fs";
import {
  chmod,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { EpisodeRequestSchema } from "../contracts/episode";
import {
  bootstrapUserMode,
  bootstrapUserProfile,
} from "../fixtures/bootstrap-user";
import { dialogueUserProfile } from "../fixtures/dialogue-user";
import { hashWorkspace } from "../fixtures/workspace";
import { withHeldOutExecutionLease } from "../held-out-execution-lease";
import { scoreCell } from "../scoring/cell";
import { reserveTargetEpisode } from "../target-episode-budget";
import { RequiredMcpStartupError } from "./canary-runtime";
import {
  persistCodexEpisode,
  readOptionalArtifact,
} from "./codex-cell-artifacts";
import { defaultCodexCellDependencies } from "./codex-cell-defaults";
import {
  CallerScoreInjectionError,
  type CodexCellDependencies,
  type CodexCellOptions,
  type CompletedCodexCell,
  FixtureIntegrityError,
  type TargetHost,
} from "./codex-cell-types";
import { replayCodexEpisode } from "./codex-episode";
import { IMPACT_DECISIONS_PATH, IMPACT_REVIEW_PATH } from "./decision-seeds";
import { FixtureSetupError, stopFixtureEngine } from "./fixture-kb-setup";
import { createIsolationWorkspace } from "./isolation-workspace";
import { SKILLOPT_EVALUATION_BRANCH } from "./permissions";
import { ProcessControlError } from "./process";
import { assembleCanonicalSkills } from "./skill-assembly";
import { selectedSkillOptHost } from "./skillopt-host";
import { skillOptHostImplementation } from "./skillopt-host-registry";
import { setupTaskFixture } from "./task-fixture-setup";

export { FixtureIntegrityError } from "./codex-cell-types";
export { codexTargetHost } from "./codex-target-host";
export type {
  CodexCellDependencies,
  CodexCellOptions,
  CompletedCodexCell,
  TargetHost,
} from "./codex-cell-types";

/**
 * Codex rejects open object schemas; keep this strict like canary/optimizer.
 * `answer` carries the user-facing final answer that the evaluator's
 * final-answer lane scores.
 */
export const EPISODE_OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["completed", "answer"],
  properties: {
    completed: { type: "boolean" },
    answer: { type: "string" },
  },
} as const;

/** How many times a host that can miss its MCP connect is launched. */
export const HOST_LAUNCH_ATTEMPTS = 3;

/** True when the broker trace holds an MCP `tools/call` request. */
function brokerSawToolCall(trace: string): boolean {
  return trace.split("\n").some((line) => {
    try {
      const receipt: unknown = JSON.parse(line);
      return (
        typeof receipt === "object" &&
        receipt !== null &&
        "method" in receipt &&
        receipt.method === "tools/call"
      );
    } catch {
      return false;
    }
  });
}

const WORKSPACE_SOURCE_ROOT = "src";
const MAX_WORKSPACE_SOURCE_FILES = 64;
const MAX_WORKSPACE_SOURCE_BYTES = 256 * 1024;

/**
 * Final contents of the target's `src/` tree for the workspace-assertion lane.
 * Bounded and regular-file only; unreadable entries are skipped.
 */
export async function readWorkspaceSources(
  workspaceRoot: string,
): Promise<Readonly<Record<string, string>>> {
  const files: Record<string, string> = {};
  let bytes = 0;
  const visit = async (relative: string): Promise<void> => {
    let entries: Dirent[];
    try {
      entries = await readdir(join(workspaceRoot, relative), {
        withFileTypes: true,
      });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const child = `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        await visit(child);
      } else if (
        entry.isFile() &&
        Object.keys(files).length < MAX_WORKSPACE_SOURCE_FILES
      ) {
        try {
          const content = await readFile(join(workspaceRoot, child), "utf8");
          if (bytes + content.length > MAX_WORKSPACE_SOURCE_BYTES) continue;
          bytes += content.length;
          files[child] = content;
        } catch {
          // Unreadable files simply do not contribute.
        }
      }
    }
  };
  await visit(WORKSPACE_SOURCE_ROOT);
  // The impact-review record and the drafted decisions the commit-review
  // cases write live outside src/.
  for (const path of [IMPACT_REVIEW_PATH, IMPACT_DECISIONS_PATH]) {
    try {
      files[path] = await readFile(join(workspaceRoot, path), "utf8");
    } catch {
      // Nothing was written there.
    }
  }
  return files;
}

// SWI can encode the workspace URI into a journal filename. Keep that path
// independent of the potentially deep persistent artifact cache, including
// when TMPDIR itself points at a deep checkout.
const MAX_SHORT_TEMP_ROOT_LENGTH = 32;

async function createCellTempParent(): Promise<string> {
  const candidates = [tmpdir(), process.env.XDG_RUNTIME_DIR, "/tmp"];
  let lastError: unknown;
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (candidate === undefined) continue;
    const root = resolve(candidate);
    if (root.length > MAX_SHORT_TEMP_ROOT_LENGTH || seen.has(root)) {
      continue;
    }
    seen.add(root);
    let parent: string | undefined;
    try {
      parent = await mkdtemp(join(root, "kibi-cell-"));
      await chmod(parent, 0o700);
      return parent;
    } catch (error) {
      if (parent !== undefined) {
        await rm(parent, { recursive: true, force: true });
      }
      lastError = error;
    }
  }
  throw lastError ?? new Error("no_short_private_temp_root");
}

function selectedTargetHost(
  options: CodexCellOptions,
  dependencies: CodexCellDependencies,
): TargetHost {
  if (dependencies.targetHost !== undefined) return dependencies.targetHost;
  return skillOptHostImplementation(
    selectedSkillOptHost(options.env),
  ).targetHost(dependencies);
}

function assertNoCallerScoreInjection(options: CodexCellOptions): void {
  if (Object.hasOwn(options, "score") || Object.hasOwn(options, "receipt")) {
    throw new CallerScoreInjectionError();
  }
}

export async function runCodexCell(
  options: CodexCellOptions,
  dependencies: CodexCellDependencies = defaultCodexCellDependencies(options),
): Promise<CompletedCodexCell> {
  assertNoCallerScoreInjection(options);
  const request = EpisodeRequestSchema.parse(options.request);
  // Resolve the host before reserving budget or copying fixtures, so a bad
  // KIBI_SKILLOPT_HOST fails before any work.
  const host = selectedTargetHost(options, dependencies);
  await reserveTargetEpisode(options.env, options.sourceWorktree);
  const artifactDirectory = resolve(
    options.artifactRoot,
    "episodes",
    request.episodeId,
  );
  await mkdir(artifactDirectory, { recursive: true, mode: 0o700 });
  const cellTempParent = await createCellTempParent();
  let workspaceForCleanup:
    | Awaited<ReturnType<typeof createIsolationWorkspace>>
    | undefined;
  try {
    const workspace = await createIsolationWorkspace({
      artifactRoot: cellTempParent,
      runId: request.episodeId,
      role: "target",
    });
    workspaceForCleanup = workspace;
    const startedAt = dependencies.clock().toISOString();
    let transcript = "";
    let rawHostTranscript = "";
    let stderr = "";
    let exitCode: number | null = null;
    let termination: "exit" | "timeout" | "interrupted" = "exit";
    let brokerTrace = "";
    let diagnosticReceipt = "";
    let finalState = "";
    let infrastructureFailure: string | undefined;
    const cellExecutionLockRoot = join(
      options.artifactRoot,
      ".fixture-setup-lock",
    );
    await mkdir(cellExecutionLockRoot, { recursive: true, mode: 0o700 });
    await cp(options.fixtureRoot, workspace.target, { recursive: true });
    if (hashWorkspace(workspace.target) !== request.workspaceFixtureHash) {
      throw new FixtureIntegrityError();
    }
    // CLI-owned setup creates and validates its own infrastructure. Keep the
    // fixture's initial absent-root condition until that setup runs.
    // Only fixtures without CLI setup need a directory for broker diagnostics.
    if (
      options.evaluatorManifest.fixtureSetup === undefined ||
      options.evaluatorManifest.fixtureSetup === "none"
    ) {
      await mkdir(join(workspace.target, ".kb"), {
        recursive: true,
        mode: 0o700,
      });
    }
    await assembleCanonicalSkills({
      sourceRepoRoot: options.sourceWorktree,
      workspace: workspace.target,
      targetSkill: options.targetSkill,
      ...(options.candidate === undefined
        ? {}
        : { candidate: options.candidate }),
    });
    return await host.withLease(options.env, async () => {
      const session = await host.openSession({ workspace, env: options.env });
      try {
        const cellEnv = {
          ...session.env,
          KIBI_BRANCH: SKILLOPT_EVALUATION_BRANCH,
        };
        // Evaluator-owned precondition setup runs BEFORE staging the broker,
        // using the production CLI build of the source worktree. The packed
        // kibi-cli shadow inside the staged MCP runtime deliberately carries no
        // dependency tree, so resolving its dist/cli.js would fail on the very
        // first external require; the source build is byte-identical and
        // dependency-complete. Staging must also complete (and shut down its
        // engine daemon) before the brokered MCP server attaches the same
        // branch store, or the two Prolog clients corrupt each other's foreign
        // term handles. The model never gains direct `.kb` access; the sandbox
        // deny rule and the broker allowlist stay intact.
        const stagingCliRoot = resolve(options.sourceWorktree, "packages/cli");
        await withHeldOutExecutionLease(cellExecutionLockRoot, async () => {
          try {
            await setupTaskFixture({
              setupMode: options.evaluatorManifest.fixtureSetup,
              target: workspace.target,
              cliRoot: stagingCliRoot,
              taskId: request.taskId,
            });
          } finally {
            await stopFixtureEngine(workspace.target);
          }
        });
        // Fixture setup may log semantic-advisor calls before the broker exists.
        // Preserve those records separately so the episode journal contains only
        // model-originated calls, which must reconcile with the broker trace.
        const setupDiagnosticPath = join(workspace.target, ".kb/usage.log");
        const setupDiagnostic = await readOptionalArtifact(setupDiagnosticPath);
        if (setupDiagnostic !== "") {
          const setupDiagnosticRoot = join(
            options.artifactRoot,
            "fixture-setup-diagnostics",
          );
          await mkdir(setupDiagnosticRoot, { recursive: true, mode: 0o700 });
          await writeFile(
            join(setupDiagnosticRoot, `${request.episodeId}.jsonl`),
            setupDiagnostic,
            { mode: 0o600, flag: "wx" },
          );
          await rm(setupDiagnosticPath);
        }
        const userMode = bootstrapUserMode(request.taskId);
        if (userMode !== undefined) {
          await writeFile(
            join(workspace.privateEvidence, "scripted-user.json"),
            JSON.stringify(bootstrapUserProfile(userMode)),
            { mode: 0o600, flag: "wx" },
          );
        }
        const dialogueProfile = dialogueUserProfile(request.taskId);
        if (dialogueProfile !== undefined) {
          await writeFile(
            join(workspace.privateEvidence, "scripted-user.json"),
            JSON.stringify(dialogueProfile),
            { mode: 0o600, flag: "wx" },
          );
        }
        const broker = await dependencies.stageBroker(
          workspace,
          options.sourceWorktree,
        );
        const runtimeRoot = join(workspace.target, ".runtime");
        await mkdir(runtimeRoot, { recursive: true, mode: 0o700 });
        const outputSchema = join(runtimeRoot, "episode-output.schema.json");
        await writeFile(outputSchema, JSON.stringify(EPISODE_OUTPUT_SCHEMA), {
          mode: 0o600,
        });
        const launch = await host.prepareLaunch({
          options,
          workspace,
          broker,
          outputSchemaPath: outputSchema,
          session,
        });
        let launched = false;
        try {
          await dependencies.probeMcp({ ...broker, env: cellEnv });
          const attempts: Array<Readonly<Record<string, unknown>>> = [];
          for (let attempt = 1; ; attempt += 1) {
            launched = true;
            const result = await dependencies.run(
              launch.argv,
              workspace.target,
              cellEnv,
              options.timeoutMs,
              request.prompt,
            );
            rawHostTranscript = result.stdout;
            stderr = result.stderr;
            exitCode = result.exitCode;
            if (host.assessRun === undefined) break;
            // The host's own log of the Kibi MCP connection, read after the
            // run. A cell whose server never connected and whose broker saw
            // no `tools/call` ran no Kibi agent: it is relaunched while the
            // model ran nothing, then recorded as an infrastructure failure.
            const assessment = host.assessRun(result);
            stderr = assessment.stderr;
            const trace = await readOptionalArtifact(broker.tracePath);
            const brokerCalls = brokerSawToolCall(trace);
            const usable = assessment.connected || brokerCalls;
            attempts.push({
              attempt,
              status: assessment.status,
              brokerToolCalls: brokerCalls,
              retryable: assessment.retryable,
              exitCode: result.exitCode,
            });
            await writeFile(
              join(artifactDirectory, `${host.id}-log-attempt-${attempt}.txt`),
              `${assessment.log}\n`,
              { mode: 0o600 },
            );
            const giveUp =
              !assessment.retryable || attempt >= HOST_LAUNCH_ATTEMPTS;
            await writeFile(
              join(artifactDirectory, `${host.id}-mcp-connect.json`),
              `${JSON.stringify({ ready: usable, attempts })}\n`,
              { mode: 0o600 },
            );
            if (usable) break;
            if (giveUp) {
              // The agent never had Kibi: no final state is collected.
              launched = false;
              throw new RequiredMcpStartupError(
                `${host.id}_mcp_not_connected:${attempts.length}`,
              );
            }
            // Nothing ran: keep the failed launch's broker trace beside the
            // artifacts and start the next one from an empty chain.
            await writeFile(
              join(artifactDirectory, `broker-trace-attempt-${attempt}.jsonl`),
              trace,
              { mode: 0o600 },
            );
            await rm(broker.tracePath, { force: true });
          }
        } catch (error) {
          if (error instanceof ProcessControlError) {
            rawHostTranscript = error.result.stdout;
            stderr = error.result.stderr;
            exitCode = null;
            termination = error.kind === "timeout" ? "timeout" : "interrupted";
          } else if (error instanceof RequiredMcpStartupError) {
            infrastructureFailure = "required_mcp_startup";
          } else {
            throw error;
          }
        }
        if (launch.normalizeTranscript === undefined) {
          transcript = rawHostTranscript;
        } else {
          // Keep the host's own stream next to the normalized evidence.
          await writeFile(
            join(artifactDirectory, `raw-${host.id}-stream.jsonl`),
            rawHostTranscript,
            { mode: 0o600 },
          );
          transcript = launch.normalizeTranscript(rawHostTranscript);
        }
        brokerTrace = await readOptionalArtifact(broker.tracePath);
        diagnosticReceipt = await dependencies.diagnosticReceipt(workspace);
        if (launched) {
          finalState = await dependencies.finalState({
            workspace,
            broker,
            requests: options.finalStateRequests,
            timeoutMs: options.timeoutMs,
            env: cellEnv,
            receiptPath: join(artifactDirectory, "final-state.json"),
          });
        }
        const workspaceFiles = await readWorkspaceSources(workspace.target);
        await writeFile(
          join(artifactDirectory, "final-workspace-src.json"),
          `${JSON.stringify(workspaceFiles)}\n`,
          { mode: 0o600 },
        );
        const sealedEvidence = await dependencies.evaluateSealedEvidence({
          finalState,
          brokerTrace,
          diagnosticReceipt,
          transcript,
          workspaceFiles,
        });
        const score = scoreCell(options.evaluatorManifest, {
          ...sealedEvidence,
          finalState: { ...sealedEvidence.finalState, snapshot: finalState },
        });
        const receipt = replayCodexEpisode({
          request,
          transcript,
          stderr,
          exitCode,
          termination,
          startedAt,
          finishedAt: dependencies.clock().toISOString(),
          evidence: { brokerTrace, diagnosticReceipt, finalState },
          score,
          hiddenMarkers: options.hiddenMarkers,
          forbiddenRoots: [
            options.sourceWorktree,
            workspace.privateScorer,
            workspace.privateEvidence,
            workspace.siblingRun,
            ...session.privateRoots,
          ],
          pricingHash: options.pricingHash,
          priceAmount: options.priceAmount,
          diagnosticReceiptRequired: !sealedEvidence.diagnostic.complete,
          ...(infrastructureFailure === undefined
            ? {}
            : { infrastructureFailure }),
        });
        const receiptPath = await persistCodexEpisode(
          artifactDirectory,
          receipt,
          {
            transcript,
            stderr,
            brokerTrace,
            diagnosticReceipt,
            finalState,
          },
        );
        return { receipt, artifactDirectory, receiptPath };
      } finally {
        await session.finalize();
      }
    });
  } finally {
    try {
      if (workspaceForCleanup !== undefined) {
        await workspaceForCleanup.cleanup();
      }
    } finally {
      await rm(cellTempParent, { recursive: true, force: true });
    }
  }
}
