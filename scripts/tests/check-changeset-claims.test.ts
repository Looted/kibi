import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { recordRoute } from "../../packages/agent-core/src/route-trace.ts";
import type { RouteRunner } from "../changeset-claims.ts";
import {
  indexRepo,
  main,
  parseBunCounts,
  parseNodeCounts,
  routeRunnerEnv,
  stagedChangesets,
  testRouteRunner,
  unstagedFiles,
  worktreeRepo,
} from "../check-changeset-claims.ts";

const CHANGESET =
  '---\n"@getkibi/cli": patch\n---\n\n<!-- release: fix -->\n\n**Title.** It is refused.';
const TEST_FILE = `import { test, expect } from "bun:test";
import { createConsumerWorkspace } from "./workspace.js";
test("it is refused", () => {
  expect(createConsumerWorkspace("x")).toBeDefined();
});
`;

let root: string;
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, stdio: "pipe" });
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

function run(argv: string[], runner: RouteRunner | null = null) {
  const log: string[] = [];
  const error: string[] = [];
  const code = main(
    argv,
    root,
    {
      log: (line) => log.push(line),
      error: (line) => error.push(line),
    },
    runner,
  );
  return { code, log, error };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "kibi-claims-"));
  git("init", "-q");
  put("t/a.test.ts", TEST_FILE);
  put(".changeset/a.md", CHANGESET);
  put(".changeset/README.md", "# readme");
  git("add", "-A");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("check-changeset-claims", () => {
  test("the index is what --staged reads, the working tree otherwise", () => {
    const linked = `${CHANGESET} <!-- test: t/a.test.ts::it is refused -->\n`;
    put(".changeset/a.md", linked);
    // Not staged yet: the index still holds the unlinked changeset.
    expect(run(["--staged"]).code).toBe(1);
    expect(run([]).code).toBe(0);
    git("add", ".changeset/a.md");
    expect(run(["--staged"]).code).toBe(0);
  });

  test("prints a problem per claim and how to link it", () => {
    put(
      ".changeset/b.md",
      `${CHANGESET.replace("It is refused.", "It is refused with `A_B`.")}\n`,
    );
    const result = run([]);
    expect(result.code).toBe(1);
    expect(result.error.join("\n")).toContain(".changeset/b.md");
    expect(result.error.at(-1)).toContain("CONTRIBUTING.md");
    rmSync(join(root, ".changeset/b.md"));
  });

  test("a clean run says how many claims it checked, and prints notes", () => {
    put(
      ".changeset/c.md",
      `${CHANGESET.replace("Title.", "Spawns less.").replace("It is refused.", "It no longer spawns git.")}\n`,
    );
    const result = run([]);
    expect(result.code).toBe(0);
    expect(result.log[0]).toStartWith("note:");
    expect(result.log.at(-1)).toContain("1 claim(s)");
    rmSync(join(root, ".changeset/c.md"));
  });

  test("a missing or untracked path reads as absent", () => {
    expect(indexRepo(root).read("nope.ts")).toBeUndefined();
    expect(worktreeRepo(root).read("nope.ts")).toBeUndefined();
    expect(worktreeRepo(root).list("nope")).toEqual([]);
    put("untracked.txt", "x");
    expect(indexRepo(root).read("untracked.txt")).toBeUndefined();
    expect([...indexRepo(root).list(".changeset")].sort()).toEqual([
      "README.md",
      "a.md",
    ]);
    expect(indexRepo(root).list("nope")).toEqual([]);
  });

  test("a changeset whose name has non-ASCII letters is listed", () => {
    put(".changeset/zażółć-refusal.md", CHANGESET);
    git("add", ".changeset");
    expect(indexRepo(root).list(".changeset")).toContain("zażółć-refusal.md");
    expect(run(["--staged"]).error.join("\n")).toContain("zażółć-refusal.md");
    git("rm", "-q", "--cached", ".changeset/zażółć-refusal.md");
    rmSync(join(root, ".changeset/zażółć-refusal.md"));
  });

  test("outside a Git repository the index lists nothing", () => {
    const outside = mkdtempSync(join(tmpdir(), "kibi-claims-outside-"));
    try {
      expect(indexRepo(outside).list(".changeset")).toEqual([]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe("running the links", () => {
  const entered: RouteRunner = () => ({
    ran: true,
    passed: true,
    routes: [{ route: "cli", name: "sync" }],
  });

  test("the gate runs the links of the changesets the commit touches, CI all", () => {
    put(
      ".changeset/a.md",
      `${CHANGESET} <!-- test: t/a.test.ts::it is refused -->\n`,
    );
    git("add", ".changeset/a.md");
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "a");
    const ran: string[] = [];
    const recording: RouteRunner = (link) => {
      ran.push(link.name);
      return entered(link);
    };
    // Nothing of .changeset is staged: the gate runs no link.
    expect(run(["--staged"], recording).code).toBe(0);
    expect(ran).toEqual([]);
    expect(run([], recording).code).toBe(0);
    expect(ran).toEqual(["it is refused"]);
    put(
      ".changeset/a.md",
      `${CHANGESET} <!-- test: t/a.test.ts::it is refused --> Again.\n`,
    );
    git("add", ".changeset/a.md");
    ran.length = 0;
    expect(run(["--staged"], recording).code).toBe(0);
    expect(ran).toEqual(["it is refused"]);
    // A link whose test enters no route fails the run.
    const result = run([], () => ({ ran: true, passed: true, routes: [] }));
    expect(result.code).toBe(1);
    expect(result.error.join("\n")).toContain("reached no public route");
  });

  test("--staged refuses a link whose test file has unstaged changes", () => {
    put("t/a.test.ts", TEST_FILE);
    put(
      ".changeset/a.md",
      `${CHANGESET} <!-- test: t/a.test.ts::it is refused --> Staged.\n`,
    );
    git("add", ".changeset/a.md", "t/a.test.ts");
    let calls = 0;
    const counting: RouteRunner = (link) => {
      calls++;
      return entered(link);
    };
    expect(run(["--staged"], counting).code).toBe(0);
    expect(calls).toBe(1);
    put("t/a.test.ts", `${TEST_FILE}// edited\n`);
    const refused = run(["--staged"], counting);
    expect(refused.code).toBe(1);
    expect(refused.error.join("\n")).toContain("has unstaged changes");
    expect(calls).toBe(1);
    expect([...unstagedFiles(root)]).toEqual(["t/a.test.ts"]);
    expect([...unstagedFiles(tmpdir())]).toEqual([]);
    git("checkout", "--", "t/a.test.ts");
  });

  test("--static runs no link", () => {
    let calls = 0;
    const counting: RouteRunner = (link) => {
      calls++;
      return entered(link);
    };
    expect(run(["--static"], counting).code).toBe(0);
    expect(calls).toBe(0);
  });

  test("stagedChangesets lists added and changed changesets, with any name", () => {
    put(".changeset/zażółć.md", CHANGESET);
    git("add", ".changeset/zażółć.md");
    expect([...stagedChangesets(root)].sort()).toEqual(["a.md", "zażółć.md"]);
    expect([...stagedChangesets(tmpdir())]).toEqual([]);
    git("rm", "-q", "--cached", ".changeset/zażółć.md");
    rmSync(join(root, ".changeset/zażółć.md"));
  });

  test("the test counts are read from bun's and Node's summaries", () => {
    expect(parseBunCounts(" 3 pass\n 1 fail\n")).toEqual({ pass: 3, fail: 1 });
    expect(parseBunCounts("nothing")).toEqual({ pass: 0, fail: 0 });
    expect(
      parseNodeCounts("# tests 3\n# pass 2\n# fail 1\n# cancelled 1\n"),
    ).toEqual({ pass: 2, fail: 2 });
  });

  test("the runner runs a test alone with the trace on, and reads the trace", () => {
    const calls: { command: string; args: string[]; trace: string }[] = [];
    const fake = ((
      command: string,
      args: string[],
      options: { env: NodeJS.ProcessEnv },
    ) => {
      const trace = options.env.KIBI_ROUTE_TRACE as string;
      calls.push({ command, args, trace });
      if (args.some((arg) => arg.includes("enters"))) {
        writeFileSync(join(trace, "current-test"), "enters (a.b)");
        recordRoute("mcp", "kb_query", options.env, 7);
        // The runner's own process also "enters" a route: it is not counted.
        recordRoute("cli", "forged", options.env, 4242);
        recordRoute("cli", "runner-pid", options.env, 5555);
        appendFileSync(join(trace, "runners"), "4242\n");
        rmSync(join(trace, "current-test"));
      }
      if (args.some((arg) => arg.includes("enters"))) {
        appendFileSync(join(trace, "done"), "enters (a.b)\n");
      }
      return {
        pid: 5555,
        status: args.some((arg) => arg.includes("fails")) ? 1 : 0,
        stdout: args.some((arg) => arg.includes("silent"))
          ? undefined
          : " 1 pass\n 0 fail\n",
        stderr: "",
      };
    }) as never;
    const runner = testRouteRunner(root, 1000, fake);

    const entering = runner({ path: "t/a.test.ts", name: "enters (a.b)" });
    expect(calls[0]?.command).toBe("bun");
    expect(calls[0]?.args.slice(0, 2)).toEqual(["test", "--preload"]);
    expect(calls[0]?.args[2]).toMatch(/scripts\/route-trace-preload\.ts$/);
    expect(calls[0]?.args.slice(3, 5)).toEqual(["./t/a.test.ts", "-t"]);
    expect(calls[0]?.args[5]).toBe("(?:^| )enters \\(a\\.b\\)$");
    expect(entering).toMatchObject({
      ran: true,
      passed: true,
      routes: [
        { route: "mcp", name: "kb_query", pid: 7, test: "enters (a.b)" },
      ],
    });
    expect(existsSync(calls[0]?.trace as string)).toBe(false);

    const failing = runner({ path: "t/a.test.ts", name: "fails" });
    expect(failing).toMatchObject({ ran: true, passed: false, routes: [] });
    // A pass the preload did not see the body of finish is not a plain pass.
    const undone = runner({ path: "t/a.test.ts", name: "undone" });
    expect(undone).toMatchObject({ ran: true, passed: false });
    const silent = runner({ path: "t/a.test.ts", name: "silent" });
    expect(silent).toMatchObject({ ran: false, passed: false });
  });

  test("the linked test runs without the variables that bind a sandbox to this checkout", () => {
    const env = routeRunnerEnv(
      {
        PATH: "/bin",
        KIBI_BRANCH: "x",
        KIBI_WORKSPACE: "w",
        KIBI_PROJECT_ROOT: "p",
        KIBI_ROOT: "r",
        KB_PATH: "k",
        KIBI_KB_PATH: "k",
        KIBI_PROOF_CASE: "c",
        KIBI_TELEMETRY: "0",
        GIT_DIR: "/repo/.git/worktrees/w",
        GIT_INDEX_FILE: "/repo/.git/index.lock",
        GIT_WORK_TREE: "/repo",
      },
      "/trace",
    );
    expect(env).toEqual({
      PATH: "/bin",
      KIBI_TELEMETRY: "0",
      KIBI_ROUTE_TRACE: "/trace",
    });
  });

  test("only the linked test runs, not one whose title contains it", () => {
    let pattern = "";
    const fake = ((_c: string, args: string[]) => {
      pattern = args[5] as string;
      return { status: 0, stdout: " 1 pass\n", stderr: "" };
    }) as never;
    testRouteRunner(
      root,
      1000,
      fake,
    )({ path: "t/a.test.ts", name: "kb_x (a)" });
    expect(pattern).toBe("(?:^| )kb_x \\(a\\)$");
    expect(new RegExp(pattern).test("outer kb_x (a)")).toBe(true);
    expect(new RegExp(pattern).test("kb_x (a)")).toBe(true);
    expect(new RegExp(pattern).test("outer kb_x (a) and more")).toBe(false);
    expect(new RegExp(pattern).test("a kb_x (a)")).toBe(true);
  });

  test("a packed end-to-end link runs on Node alone, by its anchored title, and counts only its own routes", () => {
    const seen: Array<{ args: string[]; env: NodeJS.ProcessEnv }> = [];
    const fake = ((
      command: string,
      args: string[],
      options: { env: NodeJS.ProcessEnv },
    ) => {
      seen.push({ args, env: options.env });
      expect(command).toBe("node");
      const trace = options.env.KIBI_ROUTE_TRACE as string;
      // A route entered outside any test, then one inside the linked test.
      recordRoute("hook", "setup", options.env, 8);
      writeFileSync(join(trace, "current-test"), "a (x)");
      recordRoute("hook", "claude", options.env, 9);
      rmSync(join(trace, "current-test"));
      appendFileSync(join(trace, "done"), "a (x)\n");
      return { status: 0, stdout: "# pass 1\n# fail 0\n", stderr: "" };
    }) as never;
    const runner = testRouteRunner(root, 1000, fake);
    const link = {
      path: "documentation/tests/e2e/packed/x.test.ts",
      name: "a (x)",
    };
    const first = runner(link);
    const second = runner({ ...link, name: "b" });
    expect(seen).toHaveLength(2);
    expect(seen[0]?.args).toEqual([
      "scripts/run-proof-packed-e2e.mjs",
      "documentation/tests/e2e/packed/x.test.ts",
    ]);
    expect(seen[0]?.env.KIBI_PACKED_TEST_NAME_PATTERN).toBe(
      "(?:^| )a \\(x\\)$",
    );
    expect(seen[0]?.env.KIBI_PACKED_IMPORT).toMatch(
      /scripts\/route-trace-node-preload\.mjs$/,
    );
    expect(first).toMatchObject({ ran: true, passed: true, matched: 1 });
    expect(first.routes as readonly Record<string, unknown>[]).toEqual([
      { route: "hook", name: "claude", pid: 9, test: "a (x)" },
    ]);
    expect(second.routes).toEqual([]);
  });

  test("non-packed JS node:test suites run on Node while .test.ts files stay on bun", () => {
    put(
      "t/vibe.test.mjs",
      'import test from "node:test";\ntest("runs hook", () => {});\n',
    );
    put(
      "t/vibe.test.cjs",
      'const test = require("node:test");\ntest("runs cjs", () => {});\n',
    );
    put(
      "t/node-ts.test.ts",
      'import { test } from "node:test";\ntest("runs node ts", () => {});\n',
    );
    put(
      "t/fixture-ts.test.ts",
      'import { test } from "bun:test";\nconst sample = \'import test from "node:test";\';\ntest("has node:test fixture", () => {});\n',
    );

    const seen: Array<{ command: string; args: string[]; timeout?: number }> =
      [];
    const fake = ((
      command: string,
      args: string[],
      options: { env: NodeJS.ProcessEnv; timeout?: number },
    ) => {
      seen.push({ command, args, timeout: options.timeout });
      const trace = options.env.KIBI_ROUTE_TRACE as string;
      writeFileSync(join(trace, "current-test"), "runs hook");
      recordRoute("hook", "vibe", options.env, 12);
      rmSync(join(trace, "current-test"));
      appendFileSync(join(trace, "done"), "runs hook\n");
      return { status: 0, stdout: "# pass 1\n# fail 0\n", stderr: "" };
    }) as never;

    const runner = testRouteRunner(root, undefined, fake);
    const result = runner({
      path: "t/vibe.test.mjs",
      name: "runs hook",
    });
    expect(seen[0]?.command).toBe("node");
    expect(seen[0]?.timeout).toBe(900_000);
    expect(seen[0]?.args[0]).toBe("--import");
    expect(seen[0]?.args[1]).toMatch(/scripts\/route-trace-node-preload\.mjs$/);
    expect(seen[0]?.args.slice(2)).toEqual([
      "--test",
      "--test-reporter=tap",
      "--test-name-pattern=(?:^| )runs hook$",
      "t/vibe.test.mjs",
    ]);
    expect(result).toMatchObject({
      ran: true,
      passed: true,
      matched: 1,
      routes: [{ route: "hook", name: "vibe", pid: 12, test: "runs hook" }],
    });

    // `.test.cjs` also routes to `node --test`; `.test.ts` files never do,
    // even when they import `node:test` or contain `node:test` fixture strings.
    runner({ path: "t/vibe.test.cjs", name: "runs cjs" });
    expect(seen[1]?.command).toBe("node");
    runner({ path: "t/node-ts.test.ts", name: "runs node ts" });
    expect(seen[2]?.command).toBe("bun");
    runner({ path: "t/fixture-ts.test.ts", name: "has node:test fixture" });
    expect(seen[3]?.command).toBe("bun");

    rmSync(join(root, "t/vibe.test.mjs"));
    rmSync(join(root, "t/vibe.test.cjs"));
    rmSync(join(root, "t/node-ts.test.ts"));
    rmSync(join(root, "t/fixture-ts.test.ts"));
  });

  test("spawnSync errors and signals surface explicit diagnostics instead of 'ran no test'", () => {
    const timedOut = testRouteRunner(root, 5000, (() => ({
      error: Object.assign(new Error("timed out"), { code: "ETIMEDOUT" }),
      signal: "SIGTERM",
      status: null,
      stdout: "",
      stderr: "",
    })) as never)({ path: "t/a.test.ts", name: "slow" });
    expect(timedOut.passed).toBe(false);
    expect(timedOut.refused).toContain("timed out after 5000ms");

    const missing = testRouteRunner(root, 5000, (() => ({
      error: Object.assign(new Error("not found"), { code: "ENOENT" }),
      signal: null,
      status: null,
      stdout: "",
      stderr: "",
    })) as never)({ path: "t/a.test.ts", name: "missing" });
    expect(missing.passed).toBe(false);
    expect(missing.refused).toContain("failed to start (ENOENT)");

    const killed = testRouteRunner(root, 5000, (() => ({
      signal: "SIGTERM",
      status: null,
      stdout: "",
      stderr: "killed",
    })) as never)({ path: "t/a.test.ts", name: "killed" });
    expect(killed.passed).toBe(false);
    expect(killed.refused).toContain("terminated by signal SIGTERM");
  });
});

describe("the real runner on tests that only look like routes", () => {
  const repoRoot = join(import.meta.dir, "../..");
  const kibiBin = join(repoRoot, "packages/cli/bin/kibi");
  const header = `import { test, expect } from "bun:test";
import { spawnSync } from "node:child_process";
`;
  const FAKES: Record<string, string> = {
    "a comment":
      "// Driven through spawnSync( elsewhere.\n  expect(1).toBe(1);",
    "a local object": `const open = { stop: () => "LOCK" };\n  expect(open.stop()).toBe("LOCK");`,
    "a string argument": `expect(["X"], "never calls spawn(").toContain("X");`,
    "an unrelated process": `expect(spawnSync("echo", ["hi"]).status).toBe(0);`,
    "dead code": `if (Date.now() < 0) spawnSync("kibi", ["sync"]);\n  expect(1).toBe(1);`,
    "a local fake helper":
      "const kibi = () => ({ status: 1 });\n  expect(kibi().status).toBe(1);",
    "a regex literal": `const quote = /'/;\n  expect(quote.test("'")).toBe(true); // spawnSync(`,
  };
  const real = `expect(spawnSync(process.execPath, [${JSON.stringify(kibiBin)}, "--version"]).status).toBe(0);`;
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "kibi-claims-real-"));
    const body = Object.entries({ ...FAKES, "a real CLI run": real })
      .map(
        ([name, code]) =>
          `test(${JSON.stringify(name)}, () => {\n  ${code}\n});`,
      )
      .join("\n\n");
    writeFileSync(join(dir, "fakes.test.ts"), `${header}\n${body}\n`);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("each of the seven fakes passes but reaches no route", () => {
    const runner = testRouteRunner(dir);
    for (const name of Object.keys(FAKES)) {
      const result = runner({ path: "fakes.test.ts", name });
      expect(result, name).toMatchObject({
        ran: true,
        passed: true,
        routes: [],
      });
    }
  });

  test("a test that runs the CLI binary enters the cli route", () => {
    const result = testRouteRunner(dir)({
      path: "fakes.test.ts",
      name: "a real CLI run",
    });
    expect(result.passed).toBe(true);
    expect(result.routes.map((entry) => entry.route)).toContain("cli");
  });

  test("a non-packed node:test .mjs suite enters the cli route when run alone", () => {
    writeFileSync(
      join(dir, "real-node.test.mjs"),
      `import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("node test runs CLI", () => {
  const run = spawnSync(process.execPath, [${JSON.stringify(kibiBin)}, "--version"]);
  assert.equal(run.status, 0);
});
`,
    );
    const result = testRouteRunner(dir)({
      path: "real-node.test.mjs",
      name: "node test runs CLI",
    });
    expect(result.ran).toBe(true);
    expect(result.passed).toBe(true);
    expect(result.matched).toBe(1);
    expect(result.routes.map((entry) => entry.route)).toContain("cli");
  });

  test("a node:test .ts suite its package runs on Node enters the cli route when run alone", () => {
    const tests = join(dir, "packages/typed/tests");
    mkdirSync(tests, { recursive: true });
    writeFileSync(
      join(dir, "packages/typed/package.json"),
      JSON.stringify({
        scripts: {
          test: "node --experimental-strip-types --test tests/*.test.ts",
        },
      }),
    );
    writeFileSync(
      join(tests, "typed.test.ts"),
      `import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("typed node test runs CLI", () => {
  const args: string[] = [${JSON.stringify(kibiBin)}, "--version"];
  assert.equal(spawnSync(process.execPath, args).status, 0);
});
`,
    );
    const result = testRouteRunner(dir)({
      path: "packages/typed/tests/typed.test.ts",
      name: "typed node test runs CLI",
    });
    expect(result).toMatchObject({ ran: true, passed: true, matched: 1 });
    expect(result.routes.map((entry) => entry.route)).toContain("cli");
  });
});
