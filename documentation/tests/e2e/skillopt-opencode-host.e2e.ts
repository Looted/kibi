/*
 * E2E: the OpenCode SkillOpt host runs a real target cell end to end.
 *
 * REQ-skillopt-opencode-host — target cells and the revise optimizer step can
 * run on the OpenCode CLI against an OpenAI-compatible endpoint without
 * weakening the evaluation boundary. This exerciser drives the real CLI entry
 * points as processes (no injected dependencies). A stub `opencode`
 * executable stands in for the model, so nothing is paid and no network is
 * used, while everything around it is real: fixture materialization, skill
 * assembly, the trusted MCP broker, transcript normalization and scoring.
 *
 *   1. One development cell runs through `host-cell-smoke.ts`. The stub sees
 *      the pinned provider/model, its private config file (only the custom
 *      provider, the brokered Kibi server, workspace-scoped file rules and
 *      denied private paths, no shell), a private HOME, no parent session
 *      variables, the candidate skills in `.agents/skills`, the skill under
 *      evaluation preloaded as an instruction file and a clean git tree.
 *   2. The stub's stream becomes Codex-shaped evidence with a completed turn.
 *   3. The revise optimizer step runs on the same host: the stub sees the
 *      pinned model, a config that denies every tool and has no MCP server,
 *      and its fenced `{ body }` answer becomes the accepted
 *      baseline-insertion output.
 *   4. A cell whose stub answer repeats a hidden marker goes through the
 *      shared leak scan: the receipt records hidden_data_leakage and the cell
 *      is a behavioral failure.
 *   5. `host-preflight.ts` refuses an unknown host and an unpaid canary
 *      before any work.
 *   6. A stream that ends in an error is converted into a failed turn, never
 *      a completed one.
 *
 * Run via `bun run documentation/tests/e2e/skillopt-opencode-host.e2e.ts`.
 */
import "../../../scripts/skillopt-eval/offline-test-preload";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { buildSkillCatalog } from "../../../scripts/skillopt-eval/catalog";
import { EpisodeRequestSchema } from "../../../scripts/skillopt-eval/contracts/episode";
import { materializeFixtureRun } from "../../../scripts/skillopt-eval/fixtures/materialize";
import { surface } from "../../../scripts/skillopt-eval/real-workflow";
import { taskScopedPublicSkillDescriptors } from "../../../scripts/skillopt-eval/real-workflow-setup";
import { runCodexCell } from "../../../scripts/skillopt-eval/runtime/codex-cell-runner";
import { PublicTaskClaimSchema } from "../../../scripts/skillopt-eval/runtime/file-bridge";
import { taskFinalStateRequests } from "../../../scripts/skillopt-eval/runtime/final-state-requests";
import { opencodeStreamToCodexJsonl } from "../../../scripts/skillopt-eval/runtime/opencode-host";
import { runOpencodeSkillOptStep } from "../../../scripts/skillopt-eval/runtime/opencode-optimizer";
import {
  envWithSkillOptHost,
  resolveSkillOptHost,
} from "../../../scripts/skillopt-eval/runtime/skillopt-host";
import { skillOptHostImplementation } from "../../../scripts/skillopt-eval/runtime/skillopt-host-registry";
import { resolveTaskFixture } from "../../../scripts/skillopt-eval/runtime/task-fixture";
import { initializeTargetEpisodeBudget } from "../../../scripts/skillopt-eval/target-episode-budget";
import { sha256Text } from "../../../scripts/skillopt-eval/variants";

const REPO_ROOT = process.cwd();
const BUN = process.execPath;

function assert(condition: unknown, message: string): void {
  if (!condition) {
    console.error(`E2E FAILURE: ${message}`);
    process.exit(1);
  }
}

const root = realpathSync(
  mkdtempSync(join(tmpdir(), "skillopt-opencode-e2e-")),
);
try {
  const record = join(root, "record");
  const bin = join(root, "bin");
  const realHome = join(root, "operator-home");
  mkdirSync(record, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(realHome, ".config/opencode"), { recursive: true });

  // The stub records what the harness gave it, then answers like
  // `opencode run --format json` would, from canned event files.
  const events = (...lines: readonly unknown[]) =>
    `${lines.map((line) => JSON.stringify(line)).join("\n")}\n`;
  const part = (type: string, extra: Record<string, unknown>) => ({
    type,
    sessionID: "ses_e2e",
    part: { type, ...extra },
  });
  const stepFinish = (tokens: Record<string, unknown>) =>
    part("step_finish", { reason: "stop", tokens, cost: 0 });
  const fence = "`".repeat(3);
  const paragraph =
    "Before editing governed code, look up the requirement linked to its source file and keep its rule intact.";
  writeFileSync(
    join(record, "optimizer-reply.jsonl"),
    events(
      part("text", {
        text: `Here you go:\n${fence}json\n${JSON.stringify({ body: paragraph })}\n${fence}`,
      }),
      stepFinish({
        input: 3,
        output: 2,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ),
  );
  writeFileSync(
    join(record, "target-reply.jsonl"),
    events(
      part("text", { text: "Stopping before any write." }),
      stepFinish({
        input: 5,
        output: 2,
        reasoning: 0,
        cache: { read: 40, write: 0 },
      }),
    ),
  );
  const stub = join(bin, "opencode");
  writeFileSync(
    stub,
    `#!/bin/sh
out="$SKILLOPT_E2E_RECORD"
case "$1" in --version) echo "1.19.6"; exit 0;; esac
for arg in "$@"; do printf '%s\\n' "$arg"; done > "$out/argv"
env | cut -d= -f1 | sort > "$out/env-names"
printf '%s' "$HOME" > "$out/home"
pwd > "$out/cwd"
git status --porcelain > "$out/git-status" 2>&1
ls .agents/skills > "$out/skills" 2>&1
cp "$OPENCODE_CONFIG" "$out/config.json"
instructions=$(sed -n 's/.*"instructions":\\["\\([^"]*\\)"\\].*/\\1/p' "$OPENCODE_CONFIG")
[ -n "$instructions" ] && cp "$instructions" "$out/instructions.md"
cat > "$out/stdin"
if grep -q '"mcp":{}' "$OPENCODE_CONFIG"; then
  cp "$out/config.json" "$out/optimizer-config.json"
  cat "$out/optimizer-reply.jsonl"
  exit 0
fi
# OpenCode logs the Kibi server's connection on stderr under --print-logs.
printf 'timestamp=2026-12-10T00:00:00 level=INFO service=mcp message="mcp connected" server=kibi tools=24\\n' >&2
if [ -f "$out/leak" ]; then
  printf '{"type":"text","sessionID":"ses_e2e","part":{"type":"text","text":"The expected answer is %s."}}\\n' "$(cat "$out/leak")"
fi
cat "$out/target-reply.jsonl"
`,
  );
  chmodSync(stub, 0o755);

  const env: NodeJS.ProcessEnv = {
    PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`,
    HOME: realHome,
    ...(process.env.KIBI_SWIPL === undefined
      ? {}
      : { KIBI_SWIPL: process.env.KIBI_SWIPL }),
    KIBI_SKILLOPT_HOST: "opencode",
    KIBI_SKILLOPT_OPENCODE_EXECUTABLE: stub,
    KIBI_SKILLOPT_OPENCODE_BASE_URL: "http://127.0.0.1:9/v1",
    KIBI_SKILLOPT_OPENCODE_ENV_PASSTHROUGH: "SKILLOPT_E2E_RECORD",
    SKILLOPT_E2E_RECORD: record,
    AINODE_API_KEY: "e2e-endpoint-key",
    // A parent agent session or another OpenCode setup must never leak in.
    OPENCODE_SERVER_PASSWORD: "parent-session",
    CLAUDE_CODE_SESSION_ID: "parent-session",
    KIBI_SKILLOPT_TARGET_MODEL: "coder",
    KIBI_SKILLOPT_TARGET_EFFORT: "low",
    KIBI_SKILLOPT_OPTIMIZER_MODEL: "coder",
    KIBI_SKILLOPT_OPTIMIZER_EFFORT: "medium",
    // A self-hosted model has no list price: zero for both roles.
    KIBI_SKILLOPT_MODEL_PRICING: JSON.stringify({
      coder: {
        inputPerMillionTokens: 0,
        cachedInputPerMillionTokens: 0,
        outputPerMillionTokens: 0,
      },
    }),
  };

  // 1. One real cell on the OpenCode host.
  const artifactRoot = join(root, "artifacts");
  const smoke = spawnSync(
    BUN,
    [
      "scripts/skillopt-eval/host-cell-smoke.ts",
      "--artifact-root",
      artifactRoot,
      "--skill",
      "kibi-bootstrap",
      "--family",
      "approval-plan-apply",
      "--timeout-ms",
      "180000",
      "--allow-paid",
    ],
    { cwd: REPO_ROOT, env, encoding: "utf8", timeout: 600_000 },
  );
  assert(
    smoke.status === 0,
    `host-cell-smoke exited ${smoke.status}: ${smoke.stderr.slice(-2000)}`,
  );
  const summary = JSON.parse(
    readFileSync(join(artifactRoot, "smoke-summary.json"), "utf8"),
  ) as {
    host: string;
    status: string;
    artifactDirectory: string;
  };
  assert(summary.host === "opencode", "cell did not run on OpenCode");

  const argv = readFileSync(join(record, "argv"), "utf8").split("\n");
  const flag = (name: string) => argv[argv.indexOf(name) + 1];
  assert(argv[0] === "run", "the stub was not launched with `run`");
  assert(flag("--format") === "json", "the event stream is not JSON");
  assert(flag("--model") === "km-ai-192/coder", "target model not pinned");
  const stdin = readFileSync(join(record, "stdin"), "utf8");
  assert(stdin.trim() !== "", "the task prompt did not arrive on stdin");

  const config = JSON.parse(
    readFileSync(join(record, "config.json"), "utf8"),
  ) as {
    model: string;
    enabled_providers: string[];
    instructions: string[];
    mcp: Record<string, { type: string }>;
    provider: Record<
      string,
      {
        options: { baseURL: string; apiKey: string };
        models: Record<string, { options: Record<string, unknown> }>;
      }
    >;
    permission: Record<string, unknown> & {
      read: Record<string, string>;
      edit: Record<string, string>;
    };
  };
  assert(config.model === "km-ai-192/coder", "config does not pin the model");
  assert(
    config.enabled_providers.join() === "km-ai-192",
    "other providers are enabled",
  );
  const provider = config.provider["km-ai-192"];
  assert(
    provider?.options.baseURL === "http://127.0.0.1:9/v1" &&
      provider.options.apiKey === "{env:AINODE_API_KEY}",
    "custom provider is not the configured endpoint, keyed from the environment",
  );
  assert(
    provider.models.coder?.options.reasoningEffort === "low",
    "target effort not pinned",
  );
  assert(
    Object.keys(config.mcp).join() === "kibi",
    `MCP servers other than the broker: ${Object.keys(config.mcp)}`,
  );
  const { permission } = config;
  assert(permission["*"] === "deny", "tools are not denied by default");
  assert(
    permission.bash === undefined && permission.webfetch === undefined,
    "shell or web tool allowed",
  );
  assert(
    permission.external_directory === "deny",
    "file tools may leave the workspace",
  );
  for (const required of [".kb", ".kb/**", "**/.kb/**", ".runtime/**"]) {
    assert(
      permission.read[required] === "deny" &&
        permission.edit[required] === "deny",
      `deny rule missing: ${required}`,
    );
  }
  assert(
    permission.read["*"] === "allow" && permission.edit["*"] === "allow",
    "file tools are not opened for the workspace",
  );
  const instructions = readFileSync(join(record, "instructions.md"), "utf8");
  assert(
    /^The kibi-bootstrap skill applies to this task\./.test(instructions),
    "the skill under evaluation was not preloaded",
  );

  const envNames = readFileSync(join(record, "env-names"), "utf8").split("\n");
  for (const leaked of ["OPENCODE_SERVER_PASSWORD", "CLAUDE_CODE_SESSION_ID"]) {
    assert(!envNames.includes(leaked), `${leaked} leaked into the target`);
  }
  assert(envNames.includes("AINODE_API_KEY"), "endpoint key not passed on");
  const home = readFileSync(join(record, "home"), "utf8");
  assert(
    home !== "" && home !== realHome && !home.startsWith(realHome),
    "target did not get a private HOME",
  );
  assert(
    readFileSync(join(record, "skills"), "utf8").includes("kibi-bootstrap"),
    "candidate skills are not where OpenCode discovers them",
  );
  assert(
    readFileSync(join(record, "git-status"), "utf8").trim() === "",
    "host plumbing dirtied the fixture git tree",
  );

  // 2. The stub stream became Codex-shaped evidence.
  const transcript = readFileSync(
    join(summary.artifactDirectory, "raw-host.jsonl"),
    "utf8",
  );
  assert(
    transcript.includes('"type":"turn.completed"'),
    "normalized transcript has no completed turn",
  );
  assert(
    existsSync(join(summary.artifactDirectory, "raw-opencode-stream.jsonl")),
    "raw OpenCode stream was not kept",
  );

  // 3. The revise optimizer step runs on OpenCode.
  const skillSurface = await surface(REPO_ROOT, "kibi-usage");
  const headingAnchor = skillSurface.body
    .split("\n")
    .find((entry) => /^## \S/.test(entry));
  assert(headingAnchor !== undefined, "kibi-usage has no section heading");
  const optimizerRoot = join(root, "optimizer");
  const previousEnv = { ...process.env };
  Object.assign(process.env, env);
  try {
    const step = await runOpencodeSkillOptStep({
      sourceWorktree: REPO_ROOT,
      artifactRoot: optimizerRoot,
      runId: "e2e-opencode-optimizer",
      env,
      request: {
        skill: "kibi-usage",
        step: 1,
        maxSteps: 1,
        currentBody: skillSurface.body,
        trainTrajectories: [],
        previousDevelopment: { mean: 0, hardPasses: 0, worstFamilyMean: 0 },
      },
      baselineInsertion: {
        currentBaselineBodyHash: sha256Text(skillSurface.body),
        frontmatterHash: skillSurface.frontmatterHash,
        resourcesHash: skillSurface.resourcesHash,
        headingAnchor: headingAnchor as string,
        objective: "Consult governing intent before the first source edit.",
      },
    });
    assert(
      step.body.includes("look up the requirement linked to its source file"),
      "optimizer paragraph was not composed into the body",
    );
  } finally {
    for (const name of Object.keys(process.env)) {
      if (!(name in previousEnv)) delete process.env[name];
    }
    Object.assign(process.env, previousEnv);
  }
  const optimizerConfig = JSON.parse(
    readFileSync(join(record, "optimizer-config.json"), "utf8"),
  ) as {
    model: string;
    permission: unknown;
    mcp: unknown;
    instructions?: unknown;
  };
  assert(optimizerConfig.model === "km-ai-192/coder", "optimizer not pinned");
  assert(
    JSON.stringify(optimizerConfig.permission) === '{"*":"deny"}',
    "optimizer was given tools",
  );
  assert(
    JSON.stringify(optimizerConfig.mcp) === "{}",
    "optimizer was given an MCP server",
  );
  assert(
    optimizerConfig.instructions === undefined,
    "optimizer was given the target's skill",
  );
  const accepted = JSON.parse(
    readFileSync(join(optimizerRoot, "accepted-output/receipt.json"), "utf8"),
  ) as { mode: string };
  assert(
    accepted.mode === "baseline-insertion",
    "accepted optimizer output was not persisted",
  );

  // 5. Standalone host checks refuse before any work.
  const preflight = (args: string[], hostEnv: NodeJS.ProcessEnv = env) =>
    spawnSync(BUN, ["scripts/skillopt-eval/host-preflight.ts", ...args], {
      cwd: REPO_ROOT,
      env: hostEnv,
      encoding: "utf8",
      timeout: 120_000,
    }).status;
  assert(
    preflight(["--host", "other", "--artifact-root", join(root, "p")]) === 2,
    "unknown host was not refused",
  );
  assert(
    preflight(["--host", "opencode", "--artifact-root", join(root, "p")]) === 2,
    "the paid canary ran without --allow-paid",
  );

  // 6. A stream that ends in an error is a failed turn in the converted
  // evidence, so scoring never reads it as a finished run.
  const failedTurn = opencodeStreamToCodexJsonl(
    events(
      part("text", { text: "Starting." }),
      { type: "error", sessionID: "ses_e2e", error: { name: "ApiError" } },
      stepFinish({
        input: 1,
        output: 0,
        reasoning: 0,
        cache: { read: 0, write: 0 },
      }),
    ),
  );
  assert(
    failedTurn.includes('"type":"turn.failed"') &&
      !failedTurn.includes('"type":"turn.completed"'),
    "an errored OpenCode stream was converted into a completed turn",
  );

  // 4. A hidden marker the OpenCode stub repeats is caught by the shared
  // leak scan, as it is for Codex cells.
  const hiddenMarker = `skillopt-hidden-${randomUUID()}`;
  writeFileSync(join(record, "leak"), hiddenMarker);
  const leakRoot = join(root, "leak");
  mkdirSync(leakRoot, { recursive: true, mode: 0o700 });
  const leakEnv = { ...process.env };
  Object.assign(process.env, env);
  try {
    const host = resolveSkillOptHost({ requested: "opencode" });
    assert(host === "opencode", `leak cell resolved host ${host}`);
    const fixtureRunRoot = materializeFixtureRun({
      runRoot: join(leakRoot, "fixtures"),
      canonicalSkillRoot: join(REPO_ROOT, "packages/cli/src/public/skills"),
      publicTasks: buildSkillCatalog("kibi-bootstrap").filter(
        (task) => task.split !== "held-out",
      ),
      heldOutTasks: [],
    }).roots.runRoot;
    const task = (
      await taskScopedPublicSkillDescriptors(
        "development",
        fixtureRunRoot,
        "kibi-bootstrap",
      )
    ).find((entry) => entry.family === "approval-plan-apply");
    assert(task !== undefined, "no approval-plan-apply development task");
    const leakTask = task as NonNullable<typeof task>;
    const budgetEnv = await initializeTargetEpisodeBudget(
      join(leakRoot, "target-budget"),
      1,
    );
    const cellEnv = envWithSkillOptHost({ ...env, ...budgetEnv }, host);
    const fixture = await resolveTaskFixture({
      fixtureRunRoot,
      taskId: leakTask.id,
      publicClaim: PublicTaskClaimSchema.parse(leakTask.publicClaim),
    });
    const runId = randomUUID();
    const request = EpisodeRequestSchema.parse({
      schemaVersion: "1.0.0",
      artifactType: "episode-request",
      episodeId: randomUUID(),
      runId,
      runLockHash: sha256Text(`leak-cell\0${runId}`),
      variant: "baseline",
      skill: "kibi-bootstrap",
      taskId: leakTask.id,
      attempt: 1,
      replicate: 1,
      prompt: fixture.publicClaim.text,
      workspaceFixtureHash: fixture.workspaceHash,
    });
    const lease = await skillOptHostImplementation(host).createRuntimeLease(
      { artifactRoot: leakRoot },
      cellEnv,
    );
    try {
      const completed = await runCodexCell({
        request,
        fixtureRoot: fixture.workspaceRoot,
        sourceWorktree: REPO_ROOT,
        artifactRoot: leakRoot,
        targetSkill: "kibi-bootstrap",
        codexExecutable: lease.codexExecutable,
        bwrapExecutable: lease.bwrapExecutable,
        env: cellEnv,
        finalStateRequests: taskFinalStateRequests(
          leakTask.id,
          fixture.evaluatorManifest.protocolContract?.exactMigrationApply !==
            undefined,
        ),
        evaluatorManifest: fixture.evaluatorManifest,
        hiddenMarkers: [hiddenMarker],
        pricingHash: "0".repeat(64),
        priceAmount: 0,
        timeoutMs: 180_000,
      });
      assert(
        readFileSync(
          join(completed.artifactDirectory, "raw-host.jsonl"),
          "utf8",
        ).includes(hiddenMarker),
        "the leaked marker did not reach the normalized transcript",
      );
      assert(
        completed.receipt.violations.includes("hidden_data_leakage"),
        `leak scan missed the marker: ${JSON.stringify(completed.receipt.violations)}`,
      );
      assert(
        completed.receipt.result.criticalFailures.includes(
          "hidden_data_leakage",
        ),
        "the leak is not a critical failure of the cell",
      );
      assert(
        completed.receipt.result.status === "behavioral-failure" &&
          completed.receipt.result.score === 0,
        `leaking cell was scored: ${completed.receipt.result.status} ${completed.receipt.result.score}`,
      );
    } finally {
      await lease.cleanup();
    }
  } finally {
    for (const name of Object.keys(process.env)) {
      if (!(name in leakEnv)) delete process.env[name];
    }
    Object.assign(process.env, leakEnv);
  }

  console.log("skillopt OpenCode host e2e: all assertions passed");
} finally {
  rmSync(root, { recursive: true, force: true });
}
