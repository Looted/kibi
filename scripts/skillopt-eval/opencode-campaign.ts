import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type { CampaignDependencies } from "./campaign-workflow";
import {
  type PreflightConfig,
  type PreflightReceipt,
  sourceWorktreeIsClean,
} from "./legacy-preflight";
import { resolveArtifactRoot } from "./runtime/artifact-root";
import { RuntimePrerequisiteError } from "./runtime/canary-errors";
import {
  RequiredMcpStartupError,
  probeRequiredMcp,
} from "./runtime/canary-runtime";
import { createIsolationWorkspace } from "./runtime/isolation-workspace";
import { stageKibiMcpBroker } from "./runtime/mcp-broker-stage";
import {
  SkillOptModelConfigError,
  assertSkillOptModelsReadyForPaidWork,
  resolveSkillOptModelConfig,
} from "./runtime/models";
import {
  createOpencodeRuntimeLease,
  opencodeTargetEnv,
  resolveOpencodeExecutable,
  runOpencodeModelCanary,
} from "./runtime/opencode-host";
import { runOpencodeSkillOptStep } from "./runtime/opencode-optimizer";
import type {
  CanaryRunner,
  CapabilityCanaryOptions,
  CapabilityCanaryReceipt,
} from "./runtime/permissions";
import { ProcessControlError, runBoundedProcess } from "./runtime/process";

const run: CanaryRunner = (argv, cwd, env, timeoutMs, stdin) =>
  runBoundedProcess({ argv, cwd, env, timeoutMs, stdin });

/**
 * OpenCode preflight: clean source, `opencode --version`, priced models and a
 * real brokered MCP startup probe. No model call. `bwrap` is reported false
 * because the OpenCode host relies on permission rules, not an OS sandbox.
 */
export async function runOpencodePreflight(
  config: PreflightConfig,
): Promise<PreflightReceipt> {
  const sourceWorktree = resolve(config.sourceWorktree ?? process.cwd());
  const env = config.env ?? process.env;
  const models = resolveSkillOptModelConfig(env);
  let state = {
    codexVersion: null as string | null,
    sourceClean: false,
    configValid: false,
  };
  const receipt = (verdict: "pass" | "no-go", reason?: string) => ({
    verdict,
    runId: config.runId,
    targetModel: models.targetModel,
    optimizerModel: models.optimizerModel,
    skilloptCommit: "b860a5cf88ce75e2bd02ca981ac21fb28cffba83" as const,
    codexVersion: state.codexVersion,
    authMode: null,
    bwrap: false,
    sourceClean: state.sourceClean,
    configValid: state.configValid,
    paidModelCalls: 0 as const,
    ...(reason === undefined ? {} : { reason }),
  });
  const clean = await sourceWorktreeIsClean(sourceWorktree, env);
  state = { ...state, sourceClean: clean };
  if (!clean) return receipt("no-go", "source_not_clean");
  const artifactRoot = await resolveArtifactRoot(config.artifactRoot);
  const workspace = await createIsolationWorkspace({
    artifactRoot,
    runId: config.runId,
    role: "target",
  });
  try {
    assertSkillOptModelsReadyForPaidWork(env);
    const opencodeExecutable = await resolveOpencodeExecutable(env);
    const version = await run(
      [opencodeExecutable, "--version"],
      workspace.target,
      { PATH: process.env.PATH ?? "/usr/bin:/bin" },
      15_000,
    );
    if (version.exitCode !== 0)
      return receipt("no-go", "missing_host:opencode");
    state = { ...state, codexVersion: `opencode ${version.stdout.trim()}` };
    await mkdir(join(workspace.target, ".kb"), {
      recursive: true,
      mode: 0o700,
    });
    const broker = await stageKibiMcpBroker(workspace, sourceWorktree);
    await probeRequiredMcp({
      ...broker,
      env: opencodeTargetEnv({
        env,
        opencodeExecutable,
        privateConfigDir: workspace.codexHome,
        sandboxHome: workspace.sandboxHome,
      }),
    });
    state = { ...state, configValid: true };
    return receipt("pass");
  } catch (error) {
    if (
      error instanceof RuntimePrerequisiteError ||
      error instanceof RequiredMcpStartupError ||
      error instanceof ProcessControlError ||
      error instanceof SkillOptModelConfigError
    )
      return receipt("no-go", error.message);
    throw error;
  } finally {
    await workspace.cleanup();
  }
}

export async function runOpencodeCanary(
  options: CapabilityCanaryOptions,
): Promise<CapabilityCanaryReceipt> {
  const env = options.env ?? process.env;
  const models = assertSkillOptModelsReadyForPaidWork(env);
  const artifactRoot = await resolveArtifactRoot(options.artifactRoot);
  const scratchRoot = join(artifactRoot, ".runtime");
  await mkdir(scratchRoot, { recursive: true, mode: 0o700 });
  const root = await mkdtemp(join(scratchRoot, "opencode-canary-"));
  const runs = [];
  try {
    // Both roles are probed: `revise` calls the optimizer model and the
    // other commands call the target model.
    for (const role of ["target", "optimizer"] as const) {
      runs.push(
        await runOpencodeModelCanary({ role, env, scratchRoot: root, run }),
      );
      if (runs.at(-1)?.passed !== true) break;
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  const failed = runs.find((entry) => !entry.passed);
  const attempts = runs.length as 0 | 1 | 2;
  return {
    verdict: failed === undefined && runs.length === 2 ? "pass" : "no-go",
    runId: options.runId,
    targetModel: models.targetModel,
    optimizerModel: models.optimizerModel,
    authMode: null,
    paidModelCalls: attempts,
    modelInvocationAttempts: attempts,
    modelRuns: runs.map((entry) => ({
      role: entry.role,
      model: entry.model,
      events: entry.events,
    })),
    events: runs.map((entry) => ({
      type: "opencode.canary",
      role: entry.role,
      passed: entry.passed,
      hostReportedCostUsd: entry.reportedCostUsd,
      ...(entry.reason === undefined ? {} : { reason: entry.reason }),
    })),
    ...(failed === undefined
      ? {}
      : { phase: "model" as const, reason: failed.reason ?? "canary_failed" }),
  };
}

/**
 * Campaign dependency overrides for the OpenCode host: every command runs
 * there, including the `revise` optimizer step. Registered in
 * `runtime/skillopt-host-registry.ts`.
 */
export function opencodeCampaignDependencies(
  env: NodeJS.ProcessEnv = process.env,
): Partial<CampaignDependencies> {
  return {
    runPreflight: runOpencodePreflight,
    runCanary: runOpencodeCanary,
    createRuntimeLease: (options) => createOpencodeRuntimeLease(options, env),
    runOptimizerStep: runOpencodeSkillOptStep,
    optimizerModelSource: "runOpencodeSkillOptStep",
  };
}
