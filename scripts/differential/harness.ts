import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type NormalizeContext, normalizeOutput } from "./normalize.js";
import type {
  CliResult,
  RunOptions,
  Scenario,
  ScenarioContext,
  ScenarioResult,
  Side,
} from "./types.js";

export const DEFAULT_TIMEOUT_MS = 120_000;

const LOCALE = [
  "LANG",
  "LC_ALL",
  "LC_CTYPE",
  "LC_COLLATE",
  "LC_MESSAGES",
  "LANGUAGE",
];

/** SIGKILLs a process group; false when there is no such group. */
export function killProcessGroup(pid: number): boolean {
  try {
    process.kill(-pid, "SIGKILL");
    return true;
  } catch {
    return false;
  }
}

/** Runs one program and captures it whole; a timeout kills its process group. */
export function spawnCaptured(
  command: string,
  args: readonly string[],
  options: Readonly<{
    cwd: string;
    env: Readonly<Record<string, string | undefined>>;
    input?: string;
    timeoutMs: number;
  }>,
): Promise<CliResult> {
  return new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = {};
    for (const [key, value] of Object.entries(options.env)) {
      if (value !== undefined) env[key] = value;
    }
    const child = spawn(command, [...args], {
      cwd: options.cwd,
      env,
      detached: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    const timer = setTimeout(() => {
      timedOut = true;
      if (!killProcessGroup(child.pid as number)) child.kill("SIGKILL");
    }, options.timeoutMs);
    // A program that exits early closes stdin under us; that is not an error.
    child.stdin.on("error", () => undefined);
    child.stdin.end(options.input ?? "");
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({
        code: null,
        signal: null,
        stdout,
        stderr: `${stderr}${error.message}`,
        timedOut,
      });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr, timedOut });
    });
  });
}

export type Spawn = typeof spawnCaptured;

/**
 * The environment every scenario starts from: telemetry off, no locale
 * (as in cron, hooks and containers), Git and Kibi state inside the scenario
 * directory so nothing leaks from or into the developer's machine.
 */
export function scenarioEnvironment(
  dir: string,
  base: Readonly<Record<string, string | undefined>>,
): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(base)) {
    if (
      key.startsWith("KIBI_") &&
      key !== "KIBI_SWIPL" &&
      key !== "KIBI_SWIPL_HOME"
    )
      continue;
    if (LOCALE.includes(key)) continue;
    env[key] = value;
  }
  return {
    ...env,
    HOME: path.join(dir, "home"),
    KIBI_RUNTIME_DIR: path.join(dir, "runtime"),
    KIBI_TELEMETRY: "0",
    KIBI_ENGINE_IDLE_TIMEOUT_MS: "20000",
    NODE_ENV: undefined,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Fixture",
    GIT_AUTHOR_EMAIL: "fixture@example.com",
    GIT_COMMITTER_NAME: "Fixture",
    GIT_COMMITTER_EMAIL: "fixture@example.com",
  };
}

export type RunScenarioDeps = Readonly<{
  spawn: Spawn;
  tmpRoot: string;
  baseEnv: Readonly<Record<string, string | undefined>>;
  /** Node binary used to run the entry scripts. */
  node: string;
}>;

function formatResult(result: CliResult): string {
  const status = result.timedOut
    ? "timed out"
    : result.signal !== null
      ? `signal ${result.signal}`
      : `exit ${result.code}`;
  const parts = [`(${status})`];
  if (result.stdout.trim() !== "")
    parts.push(`stdout:\n${result.stdout.trimEnd()}`);
  if (result.stderr.trim() !== "")
    parts.push(`stderr:\n${result.stderr.trimEnd()}`);
  return parts.join("\n");
}

export function normalizeContextFor(
  side: Side,
  dir: string,
  tmpRoot: string,
): NormalizeContext {
  const real = realpathSync(dir);
  return {
    roots: [
      [real, "<ws>"],
      [dir, "<ws>"],
      [realpathSync(tmpRoot), "<tmp>"],
      [tmpRoot, "<tmp>"],
    ],
    versions: side.versions,
  };
}

/** Stops every process whose command line names this scenario's directory. */
async function killStragglers(
  deps: RunScenarioDeps,
  dir: string,
): Promise<void> {
  await deps.spawn("pkill", ["-9", "-f", dir], {
    cwd: deps.tmpRoot,
    env: deps.baseEnv,
    timeoutMs: 10_000,
  });
}

export async function runScenario(
  scenario: Scenario,
  side: Side,
  deps: RunScenarioDeps,
): Promise<ScenarioResult> {
  mkdirSync(deps.tmpRoot, { recursive: true });
  const dir = mkdtempSync(
    path.join(deps.tmpRoot, `${scenario.id.slice(0, 24)}-`),
  );
  const env = scenarioEnvironment(dir, deps.baseEnv);
  mkdirSync(path.join(dir, "home"), { recursive: true });
  const sections: string[] = [];
  const run = (
    command: string,
    args: readonly string[],
    options: RunOptions = {},
  ): Promise<CliResult> =>
    deps.spawn(command, args, {
      cwd: options.cwd ?? dir,
      env: { ...env, ...options.env },
      input: options.input,
      timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
  const context: ScenarioContext = {
    side,
    dir,
    env,
    run,
    kibi: (args, options) => run(deps.node, [side.kibi, ...args], options),
    kibiMcp: (options) => run(deps.node, [side.kibiMcp], options),
    codexHook: (payload, options) =>
      run(deps.node, [side.codexHookRunner], {
        ...options,
        input: JSON.stringify(payload),
      }),
    observe(label, value) {
      sections.push(
        `## ${label}\n${typeof value === "string" ? value : formatResult(value)}`,
      );
    },
  };
  try {
    await scenario.run(context);
  } catch (error) {
    sections.push(`## scenario error\n${(error as Error).message}`);
  } finally {
    await killStragglers(deps, dir);
  }
  const transcript = normalizeOutput(
    sections.join("\n\n"),
    normalizeContextFor(side, dir, deps.tmpRoot),
  );
  return { id: scenario.id, transcript };
}

/** Runs `tasks` with at most `limit` in flight, keeping input order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await task(items[index] as T);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}

export function defaultTmpRoot(): string {
  return path.join(tmpdir(), "kibi-differential");
}
