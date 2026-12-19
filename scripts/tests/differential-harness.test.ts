import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type Spawn,
  defaultTmpRoot,
  killProcessGroup,
  mapLimit,
  normalizeContextFor,
  runScenario,
  scenarioEnvironment,
  spawnCaptured,
} from "../differential/harness";
import type { CliResult, Scenario, Side } from "../differential/types";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});
function tmp(): string {
  const root = mkdtempSync(path.join(tmpdir(), "differential-harness-"));
  roots.push(root);
  return root;
}

const SIDE: Side = {
  name: "candidate",
  label: "this checkout",
  versions: ["2.48.0"],
  kibi: "/x/kibi",
  kibiMcp: "/x/kibi-mcp",
  codexHookRunner: "/x/hook.mjs",
};

describe("spawnCaptured", () => {
  test("captures output, exit code and input", async () => {
    const result = await spawnCaptured(
      "node",
      [
        "-e",
        "process.stdin.on('data', d => { process.stdout.write('in:' + d); console.error('err'); process.exit(3); })",
      ],
      {
        cwd: tmp(),
        env: { PATH: process.env.PATH, KEEP: "1", DROP: undefined },
        input: "hello",
        timeoutMs: 20_000,
      },
    );
    expect(result).toEqual({
      code: 3,
      signal: null,
      stdout: "in:hello",
      stderr: "err\n",
      timedOut: false,
    });
  });

  test("passes only the environment it is given, and tolerates an early exit", async () => {
    const result = await spawnCaptured(
      "node",
      [
        "-e",
        "console.log(process.env.KEEP ?? 'none', process.env.HOME ?? 'nohome')",
      ],
      {
        cwd: tmp(),
        env: { PATH: process.env.PATH, KEEP: "yes" },
        input: "ignored".repeat(100_000),
        timeoutMs: 20_000,
      },
    );
    expect(result.stdout).toBe("yes nohome\n");
  });

  test("kills a program that outlives its timeout", async () => {
    const result = await spawnCaptured(
      "node",
      ["-e", "setInterval(() => {}, 1000)"],
      {
        cwd: tmp(),
        env: { PATH: process.env.PATH },
        timeoutMs: 300,
      },
    );
    expect(result.timedOut).toBe(true);
    expect(result.signal).toBe("SIGKILL");
  });

  test("reports a program that cannot start", async () => {
    const result = await spawnCaptured("definitely-not-a-program-xyz", [], {
      cwd: tmp(),
      env: {},
      timeoutMs: 5_000,
    });
    expect(result.code).toBeNull();
    expect(result.stderr).toContain("definitely-not-a-program-xyz");
  });
});

describe("killProcessGroup", () => {
  test("is false for a group that does not exist", () => {
    expect(killProcessGroup(2_000_000_000)).toBe(false);
  });
});

describe("scenarioEnvironment", () => {
  test("isolates state in the scenario directory, drops Kibi and locale variables, keeps the Prolog choice", () => {
    const env = scenarioEnvironment("/tmp/s", {
      PATH: "/bin",
      LANG: "C.UTF-8",
      LC_ALL: "C.UTF-8",
      KIBI_BRANCH: "x",
      KIBI_SWIPL: "system",
      KIBI_SWIPL_HOME: "/swipl",
      NODE_ENV: "test",
    });
    expect(env.PATH).toBe("/bin");
    expect(env.LANG).toBeUndefined();
    expect(env.LC_ALL).toBeUndefined();
    expect(env.KIBI_BRANCH).toBeUndefined();
    expect(env.KIBI_SWIPL).toBe("system");
    expect(env.KIBI_SWIPL_HOME).toBe("/swipl");
    expect(env.NODE_ENV).toBeUndefined();
    expect(env.HOME).toBe("/tmp/s/home");
    expect(env.KIBI_RUNTIME_DIR).toBe("/tmp/s/runtime");
    expect(env.KIBI_TELEMETRY).toBe("0");
    expect(env.GIT_CONFIG_GLOBAL).toBe("/dev/null");
  });
});

describe("mapLimit", () => {
  test("keeps input order and never exceeds the limit", async () => {
    let running = 0;
    let peak = 0;
    const results = await mapLimit([30, 5, 20, 1], 2, async (delay) => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, delay));
      running -= 1;
      return delay * 2;
    });
    expect(results).toEqual([60, 10, 40, 2]);
    expect(peak).toBe(2);
    expect(await mapLimit([], 3, async () => 1)).toEqual([]);
  });
});

describe("runScenario", () => {
  function fakeSpawn(
    calls: {
      command: string;
      args: readonly string[];
      cwd: string;
      input?: string;
      env: Record<string, string | undefined>;
    }[],
  ): Spawn {
    return async (command, args, options) => {
      calls.push({
        command,
        args,
        cwd: options.cwd,
        input: options.input,
        env: { ...options.env },
      });
      return {
        code: 0,
        signal: null,
        stdout: `ran ${command}`,
        stderr: "",
        timedOut: false,
      } satisfies CliResult;
    };
  }

  test("runs the scenario with a context bound to the side and normalizes the transcript", async () => {
    const tmpRoot = tmp();
    const calls: Parameters<typeof fakeSpawn>[0] = [];
    const scenario: Scenario = {
      id: "demo",
      findings: [1],
      summary: "demo",
      expect: { includes: ["x"] },
      async run(context) {
        context.observe("text", `${context.dir}/file version 2.48.0`);
        context.observe(
          "kibi",
          await context.kibi(["status"], {
            cwd: "/elsewhere",
            env: { EXTRA: "1" },
          }),
        );
        await context.kibiMcp({ input: "{}" });
        await context.codexHook({ hook_event_name: "Stop" });
        await context.run("git", ["status"], { timeoutMs: 5 });
        context.observe("failed", {
          code: 1,
          signal: null,
          stdout: "",
          stderr: "bad\n",
          timedOut: false,
        });
        context.observe("killed", {
          code: null,
          signal: "SIGKILL",
          stdout: "out",
          stderr: "",
          timedOut: false,
        });
        context.observe("hung", {
          code: null,
          signal: "SIGKILL",
          stdout: "",
          stderr: "",
          timedOut: true,
        });
      },
    };
    const result = await runScenario(scenario, SIDE, {
      spawn: fakeSpawn(calls),
      tmpRoot,
      baseEnv: { PATH: "/bin" },
      node: "node",
    });
    expect(result.id).toBe("demo");
    expect(result.transcript).toContain("## text\n<ws>/file version <version>");
    expect(result.transcript).toContain("## kibi\n(exit 0)\nstdout:\nran node");
    expect(result.transcript).toContain("## failed\n(exit 1)\nstderr:\nbad");
    expect(result.transcript).toContain("(signal SIGKILL)");
    expect(result.transcript).toContain("(timed out)");
    const kibi = calls[0];
    expect(kibi?.command).toBe("node");
    expect(kibi?.args).toEqual(["/x/kibi", "status"]);
    expect(kibi?.cwd).toBe("/elsewhere");
    expect(kibi?.env.EXTRA).toBe("1");
    expect(calls[1]?.args).toEqual(["/x/kibi-mcp"]);
    expect(calls[2]?.args).toEqual(["/x/hook.mjs"]);
    expect(calls[2]?.input).toBe('{"hook_event_name":"Stop"}');
    expect(calls.at(-1)?.command).toBe("pkill");
  });

  test("records an error thrown by the scenario instead of failing the run", async () => {
    const scenario: Scenario = {
      id: "throws",
      findings: [1],
      summary: "throws",
      expect: { includes: ["x"] },
      async run() {
        throw new Error("boom");
      },
    };
    const result = await runScenario(scenario, SIDE, {
      spawn: fakeSpawn([]),
      tmpRoot: tmp(),
      baseEnv: {},
      node: "node",
    });
    expect(result.transcript).toBe("## scenario error\nboom");
  });

  test("normalizeContextFor maps the scenario directory and the temp root", () => {
    const root = tmp();
    writeFileSync(path.join(root, "f"), "");
    const context = normalizeContextFor(SIDE, root, root);
    expect(context.versions).toEqual(["2.48.0"]);
    expect(context.roots.map(([, token]) => token)).toEqual([
      "<ws>",
      "<ws>",
      "<tmp>",
      "<tmp>",
    ]);
  });

  test("defaultTmpRoot is inside the system temp directory", () => {
    expect(defaultTmpRoot().startsWith(tmpdir())).toBe(true);
  });
});
