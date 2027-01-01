import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export type SuiteSummary = {
  pass: number;
  fail: number;
  files: number;
};

type Batch = {
  label: string;
  args: string[];
};

export function isolatedUnitBatchEnv(
  runtimeDirectory: string,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    // Curated Bun batches are test processes even when the caller did not
    // export NODE_ENV. Several CLI fixtures deliberately exercise the
    // one-shot Prolog path selected by this mode.
    NODE_ENV: "test",
    KIBI_ENGINE_IDLE_TIMEOUT_MS: "30000",
    KIBI_RUNTIME_DIR: runtimeDirectory,
    // Mock SkillOpt episodes must never contend with a developer's live
    // authentication lease or write under their real Codex home.
    CODEX_HOME: join(runtimeDirectory, "codex-home"),
  };
  // Proof CI sets KIBI_BRANCH for the dogfood detached HEAD. Unit batches are
  // independent Git sandboxes and must resolve their own branch identity.
  Reflect.deleteProperty(env, "KIBI_BRANCH");
  // Host workspace identity must not leak into shard sandboxes (MCP env
  // resolution walks KIBI_WORKSPACE before local .git/.kb markers).
  for (const key of ["KIBI_WORKSPACE", "KIBI_PROJECT_ROOT", "KIBI_ROOT"]) {
    Reflect.deleteProperty(env, key);
  }
  // A developer's own usage-telemetry opt-in would switch on logging that
  // tests assert is off by default; telemetry tests opt in explicitly.
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  // In-process env tests may leave KIBI_*_PATH overrides on process.env when
  // Bun isolate is not a hard process boundary. Those overrides make every
  // later Prolog/daemon start look for /tmp/kb.pl and fail closed.
  for (const key of Object.keys(env)) {
    if (
      key === "KIBI_KB_PL_PATH" ||
      key === "KIBI_KB_PATH" ||
      key === "KB_PATH" ||
      /^KIBI_.+_PATH$/.test(key)
    ) {
      Reflect.deleteProperty(env, key);
    }
  }
  return env;
}

// covered_by TEST-root-suite-batch-diagnostics
export const BATCH_TIMEOUT_MINUTES = 25;
export const BATCH_CONCURRENCY = 2;

/**
 * Worker count for the curated suite: `KIBI_TEST_CONCURRENCY` when it is a
 * positive integer (machines with spare cores), otherwise BATCH_CONCURRENCY.
 */
export function batchConcurrency(env: NodeJS.ProcessEnv = process.env): number {
  const parsed = Number(env.KIBI_TEST_CONCURRENCY);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : BATCH_CONCURRENCY;
}
export const TEST_ENGINE_SHUTDOWN_TIMEOUT_MS = 5_000;
/** Journaled engine and SkillOpt trainer tests exceed Bun's 15s default. */
// covered_by TEST-test-journaled-engine-harness
export const CLI_ENGINE_BATCH_TIMEOUT_MS = 120_000;

type BatchOutcome = {
  timedOut: boolean;
  status: number | null;
  summaryCount: number;
};

// covered_by TEST-root-suite-batch-diagnostics
export function getBatchFailureMessage(
  label: string,
  outcome: BatchOutcome,
): string | null {
  if (outcome.timedOut) {
    return `${label} timed out after ${BATCH_TIMEOUT_MINUTES} minutes (status ${outcome.status ?? "null"}; ${outcome.summaryCount} summaries).`;
  }
  if (outcome.status !== 0) {
    return `${label} exited with status ${outcome.status ?? "null"} (${outcome.summaryCount} summaries).`;
  }
  if (outcome.summaryCount !== 1) {
    return `Expected one Bun summary for ${label}, got ${outcome.summaryCount}.`;
  }
  return null;
}

const CLI_BATCH_ARGS = [
  "test",
  "--timeout",
  String(CLI_ENGINE_BATCH_TIMEOUT_MS),
  "--isolate",
  "--max-concurrency=1",
];
// covered_by TEST-root-suite-batch-diagnostics
export function createCliUnitBatches(
  directory = "./packages/cli",
): readonly Batch[] {
  const paths: string[] = [];
  const collect = (root: string): void => {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (["node_modules", "dist", ".git", ".kb"].includes(entry.name))
        continue;
      const file = join(root, entry.name);
      if (entry.isDirectory()) collect(file);
      else if (
        entry.isFile() &&
        /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(entry.name)
      )
        paths.push(file);
    }
  };
  collect(directory);
  // Bun's module isolation does not isolate child-process state. A fresh
  // process per CLI file prevents exited Git children and daemon mocks from
  // poisoning later files; each receives its own runtime and Codex home.
  return paths.sort().map((file) => ({
    label: `cli ${file}`,
    args: [...CLI_BATCH_ARGS, `./${file}`],
  }));
}

// covered_by TEST-root-suite-batch-diagnostics
export const CLI_UNIT_BATCHES: readonly Batch[] = createCliUnitBatches();

// covered_by TEST-root-suite-batch-diagnostics
export function createIsolateBatches(
  directory = "./scripts/skillopt-eval/coverage-isolates",
): readonly Batch[] {
  // These files replace process-wide state, so two of them in one Bun process
  // fail each other: every file gets a process of its own.
  return readdirSync(directory)
    .filter((name) => name.endsWith(".test.ts"))
    .sort()
    .map((name) => ({
      label: `isolate ${name}`,
      args: [...CLI_BATCH_ARGS, `./${join(directory, name)}`],
    }));
}

const BATCHES: readonly Batch[] = [
  {
    label: "source-analysis plugins",
    args: [
      "test",
      "--timeout",
      "30000",
      "./packages/plugin-sdk/tests",
      "./packages/plugin-builtin/tests",
      "./packages/plugin-treesitter/tests",
      "./packages/plugin-jev/tests",
      "./packages/plugin-search-hints/tests",
      "./packages/plugin-search-rerank/tests",
      "./packages/plugin-local-semantic/tests",
      "./packages/plugin-ui/tests",
      "./packages/plugin-onboarding/tests",
      "./packages/plugin-sql/tests",
    ],
  },
  ...CLI_UNIT_BATCHES,
  {
    label: "skillopt evaluator",
    args: [
      "test",
      "--timeout",
      String(CLI_ENGINE_BATCH_TIMEOUT_MS),
      "./scripts/skillopt-eval/tests",
    ],
  },
  ...createIsolateBatches(),
  {
    label: "scripts",
    args: [
      "test",
      "--timeout",
      "15000",
      "./scripts/tests",
      "./scripts/benchmark-installed-staged-impact.test.mjs",
    ],
  },
  {
    label: "prolog runners",
    args: [
      "test",
      "--timeout",
      String(CLI_ENGINE_BATCH_TIMEOUT_MS),
      "./packages/core/tests/prolog-coverage-runner.test.ts",
      "./packages/core/tests/prolog-mutation-runner.test.ts",
    ],
  },
  {
    label: "runtime and swipl",
    args: [
      "test",
      "--timeout",
      "15000",
      "./packages/runtime/tests",
      "./packages/swipl/tests",
    ],
  },
  {
    label: "mcp",
    args: [
      "test",
      "--timeout",
      "15000",
      "--max-concurrency=1",
      "./packages/mcp",
    ],
  },
  {
    label: "opencode",
    args: [
      "test",
      "--timeout",
      "15000",
      "--max-concurrency=1",
      "./packages/opencode",
    ],
  },
  {
    label: "codex",
    args: ["test", "--timeout", "15000", "./packages/codex"],
  },
  {
    label: "openclaw",
    args: ["test", "--timeout", "15000", "./packages/openclaw"],
  },
  {
    label: "cursor",
    args: ["test", "--timeout", "15000", "./packages/cursor"],
  },
  {
    label: "pi",
    args: ["test", "--timeout", "15000", "./packages/pi"],
  },
  {
    label: "zcode",
    args: ["test", "--timeout", "15000", "./packages/zcode"],
  },
  {
    // The long-running MCP handshake contract lives in
    // packages/vibe/tests/launcher-contract.test.ts and runs via the proof
    // steps (proof/steps/TEST-vibe-plugin-contract-v1.json); only the fast
    // runtime unit tests join this batch so the 15s timeout stays honest.
    label: "vibe",
    args: [
      "test",
      "--timeout",
      "15000",
      "./packages/vibe/tests/common.test.ts",
      "./packages/vibe/tests/guard.test.ts",
      "./packages/vibe/tests/hooks.test.ts",
      "./packages/vibe/tests/runtime.test.ts",
    ],
  },
  {
    label: "agent-core",
    args: ["test", "--timeout", "15000", "./packages/agent-core"],
  },
  {
    label: "claude",
    args: ["test", "--timeout", "15000", "./packages/claude"],
  },
  {
    label: "antigravity",
    args: ["test", "--timeout", "15000", "./packages/antigravity"],
  },
  {
    label: "dsh",
    args: ["test", "--timeout", "15000", "./packages/dsh"],
  },
  {
    // One event script against every host's built hook runner and both
    // OpenCode entries (test/host-matrix/capabilities.ts lists what each
    // host lacks).
    label: "host matrix",
    args: ["test", "--timeout", "60000", "./test/host-matrix"],
  },
  {
    label: "vscode activation",
    args: [
      "test",
      "--timeout",
      "15000",
      "--isolate",
      "--max-concurrency=1",
      "./packages/vscode/tests/activation/extension.test.ts",
      "./packages/vscode/tests/activation/workspace.test.ts",
      "./packages/vscode/tests/activation/treeView.test.ts",
      "./packages/vscode/tests/activation/contextOnOpen.test.ts",
      "./packages/vscode/tests/activation/mcp.test.ts",
      "./packages/vscode/tests/activation-modules.test.ts",
      "./packages/vscode/tests/workspace-activation-direct.test.ts",
    ],
  },
  {
    label: "vscode core",
    args: [
      "test",
      "--timeout",
      "15000",
      "--isolate",
      "--max-concurrency=1",
      "./packages/vscode/tests/code-action-provider.test.ts",
      "./packages/vscode/tests/codeLens.test.ts",
      "./packages/vscode/tests/extension.test.ts",
      "./packages/vscode/tests/helpers.test.ts",
      "./packages/vscode/tests/hover-provider.test.ts",
      "./packages/vscode/tests/hover.test.ts",
      "./packages/vscode/tests/hover-async.test.ts",
      "./packages/vscode/tests/hover-markdown.test.ts",
      "./packages/vscode/tests/kibi-cli.test.ts",
      "./packages/vscode/tests/no-shell.test.ts",
      "./packages/vscode/tests/manifestContract.test.ts",
      "./packages/vscode/tests/manifestResolver.test.ts",
      "./packages/vscode/tests/relationshipCache.test.ts",
      "./packages/vscode/tests/symbolIndex.test.ts",
      "./packages/vscode/tests/traceability.test.ts",
      "./packages/vscode/tests/editor-traceability.test.ts",
      "./packages/vscode/tests/treeProvider.test.ts",
      "./packages/vscode/tests/vscodeMock.test.ts",
      "./packages/vscode/tests/signoff.test.ts",
      "./packages/vscode/tests/coverage-completion.test.ts",
      "./packages/vscode/tests/workspace-resolve.coverage.test.ts",
      "./packages/vscode/tests/code-lens.coverage.test.ts",
      "./packages/vscode/tests/hover-provider.coverage.test.ts",
      "./packages/vscode/tests/tree-provider.coverage.test.ts",
      "./packages/vscode/tests/providers-lcov.coverage.test.ts",
    ],
  },
  {
    label: "vscode mutation",
    args: [
      "test",
      "--config=bunfig.mutation-editors.toml",
      "--timeout",
      "15000",
      "--isolate",
      "--max-concurrency=1",
      "./packages/vscode/tests/activation/activation.mutation.test.ts",
      "./packages/vscode/tests/activation/extension.mutation.test.ts",
      "./packages/vscode/tests/code-lens.mutation.test.ts",
      "./packages/vscode/tests/symbol-index.mutation.test.ts",
      "./packages/vscode/tests/tree-provider.mutation.test.ts",
    ],
  },
];

export function listCuratedUnitBatches(): readonly Batch[] {
  return BATCHES;
}

export function parseSuiteSummaries(output: string): SuiteSummary[] {
  const summaries: SuiteSummary[] = [];
  const summaryPattern =
    /\n\s*(\d+) pass(?:\n\s*\d+ skip)?\n\s*(\d+) fail[\s\S]*?Ran \d+ tests? across (\d+) files?/g;
  for (const match of output.matchAll(summaryPattern)) {
    summaries.push({
      pass: Number(match[1]),
      fail: Number(match[2]),
      files: Number(match[3]),
    });
  }
  return summaries;
}

function processIsRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// Test batches own a private runtime directory, so every PID file in it is an
// exact engine target rather than an ambient user process.
export async function stopTestEngines(
  runtimeDirectory: string,
): Promise<number> {
  if (!existsSync(runtimeDirectory)) return 0;
  const pids: number[] = [];
  for (const entry of readdirSync(runtimeDirectory)) {
    if (!entry.endsWith(".pid")) continue;
    try {
      const pid = Number.parseInt(
        readFileSync(join(runtimeDirectory, entry), "utf8"),
        10,
      );
      if (Number.isInteger(pid) && pid > 1 && processIsRunning(pid)) {
        pids.push(pid);
      }
    } catch {
      // The daemon may remove its PID file during discovery.
    }
  }

  for (const pid of pids) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // The daemon may have completed its idle shutdown after discovery.
    }
  }

  const deadline = Date.now() + TEST_ENGINE_SHUTDOWN_TIMEOUT_MS;
  while (pids.some(processIsRunning) && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  for (const pid of pids.filter(processIsRunning)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // The process exited between the liveness check and escalation.
    }
  }
  return pids.length;
}

function formatSuiteSummary(
  summaries: Array<SuiteSummary & { label: string }>,
): string {
  const total = summaries.reduce(
    (accumulator, summary) => ({
      pass: accumulator.pass + summary.pass,
      fail: accumulator.fail + summary.fail,
      files: accumulator.files + summary.files,
    }),
    { pass: 0, fail: 0, files: 0 },
  );

  const batches = summaries
    .map(
      (summary) =>
        `  ${summary.label}: ${summary.pass} pass, ${summary.fail} fail across ${summary.files} files`,
    )
    .join("\n");

  return [
    "Curated unit suite results:",
    batches,
    `  total: ${total.pass} pass, ${total.fail} fail across ${total.files} files`,
  ].join("\n");
}

// covered_by TEST-root-suite-batch-diagnostics
export async function runBatch(
  batch: Batch,
): Promise<SuiteSummary & { label: string }> {
  console.info(`\n$ bun ${batch.args.join(" ")}`);
  const runtimeDirectory = mkdtempSync(
    join(tmpdir(), "kibi-unit-engine-runtime-"),
  );
  const child = spawn("bun", batch.args, {
    cwd: process.cwd(),
    env: isolatedUnitBatchEnv(runtimeDirectory),
    stdio: ["ignore", "pipe", "pipe"],
  });

  const outputChunks: Buffer[] = [];
  const errorChunks: Buffer[] = [];
  let timedOut = false;

  child.stdout.on("data", (chunk: Buffer) => {
    outputChunks.push(chunk);
    process.stdout.write(chunk);
  });

  child.stderr.on("data", (chunk: Buffer) => {
    errorChunks.push(chunk);
    process.stderr.write(chunk);
  });

  const timeout = setTimeout(
    () => {
      timedOut = true;
      child.kill("SIGTERM");
    },
    BATCH_TIMEOUT_MINUTES * 60 * 1000,
  );

  const status = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => resolve(code));
  }).finally(async () => {
    clearTimeout(timeout);
    const stopped = await stopTestEngines(runtimeDirectory);
    rmSync(runtimeDirectory, { recursive: true, force: true });
    if (stopped > 0) {
      console.info(
        `Stopped ${stopped} test engine${stopped === 1 ? "" : "s"} for ${batch.label}.`,
      );
    }
  });

  const summaries = parseSuiteSummaries(
    Buffer.concat([...outputChunks, ...errorChunks]).toString("utf8"),
  );
  const failureMessage = getBatchFailureMessage(batch.label, {
    timedOut,
    status,
    summaryCount: summaries.length,
  });
  if (failureMessage !== null) throw new Error(failureMessage);

  return { ...summaries[0], label: batch.label };
}

async function runCuratedUnitSuite(): Promise<number> {
  const summaries = new Array<SuiteSummary & { label: string }>(BATCHES.length);
  let nextBatch = 0;
  const workers = Array.from(
    { length: Math.min(batchConcurrency(), BATCHES.length) },
    async () => {
      while (nextBatch < BATCHES.length) {
        const index = nextBatch;
        nextBatch += 1;
        const batch = BATCHES[index];
        if (batch !== undefined) summaries[index] = await runBatch(batch);
      }
    },
  );
  const workerResults = await Promise.allSettled(workers);
  const failure = workerResults.find(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failure !== undefined) throw failure.reason;
  console.info(`\n${formatSuiteSummary(summaries)}`);
  return summaries.some((summary) => summary.fail > 0) ? 1 : 0;
}

// bun test can put this file on argv[1] without a "test" token. The curated
// suite is a script entrypoint only (`bun ./test/root.test.ts`).
// covered_by TEST-test-journaled-engine-harness
export function isCuratedSuiteEntryPoint(
  argv: readonly string[],
  modulePath: string,
  isMain: boolean,
): boolean {
  if (!isMain) return false;
  if (argv.includes("test")) return false;
  return argv[1] !== undefined && resolve(argv[1]) === resolve(modulePath);
}

const isEntryPoint = isCuratedSuiteEntryPoint(
  process.argv,
  import.meta.filename,
  import.meta.main,
);
if (isEntryPoint) {
  try {
    process.exit(await runCuratedUnitSuite());
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
