import { afterEach, describe, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  type ReplayWorktree,
  createReplayWorktree,
  signalRun,
  stagedCommit,
  withoutRepositoryEnv,
} from "../../src/operations/proof/replay-base-worktree.js";
import {
  type ReplayRepo,
  makeReplayRepo,
} from "../helpers/replay-base-repo.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function open(
  made: ReplayRepo,
  overrides: Partial<Parameters<typeof createReplayWorktree>[0]> = {},
): ReplayWorktree {
  const tree = createReplayWorktree({
    workspaceRoot: made.root,
    baseCommit: made.base,
    headCommit: made.head,
    timeoutMs: 60_000,
    ...overrides,
  });
  cleanups.push(() => tree.dispose());
  return tree;
}

const integration = (id: string, command: string[]) => ({
  id,
  producer: "command",
  command,
});

const one = () =>
  makeReplayRepo([
    {
      name: "a",
      baseTest: "grep -q 1 src/a.txt\n",
      headTest: "true\n",
    },
  ]);

describe("createReplayWorktree", () => {
  test("checks out head, restores base files and puts head back", () => {
    const made = one();
    const tree = open(made);
    const file = path.join(tree.directory, "tests/TEST-a.sh");
    expect(readFileSync(file, "utf8")).toBe("true\n");
    tree.restoreBase({
      path: "tests/TEST-a.sh",
      basePath: "tests/TEST-a.sh",
      deleted: false,
    });
    expect(readFileSync(file, "utf8")).toBe("grep -q 1 src/a.txt\n");
    tree.restoreHead({
      path: "tests/TEST-a.sh",
      basePath: "tests/TEST-a.sh",
      deleted: false,
    });
    expect(readFileSync(file, "utf8")).toBe("true\n");
    // The workspace itself is never written.
    expect(readFileSync(path.join(made.root, "tests/TEST-a.sh"), "utf8")).toBe(
      "true\n",
    );
  });

  test("reads a file's source at base and head, empty where it is absent", () => {
    const tree = open(one());
    const file = {
      path: "tests/TEST-a.sh",
      basePath: "tests/TEST-a.sh",
      deleted: false,
    };
    expect(tree.readSources(file)).toStrictEqual({
      base: "grep -q 1 src/a.txt\n",
      head: "true\n",
    });
    expect(tree.readSources({ ...file, deleted: true }).head).toBe("");
    expect(
      tree.readSources({ path: "tests/TEST-a.sh", deleted: false }),
    ).toStrictEqual({ base: "", head: "true\n" });
    expect(
      tree.readSources({ ...file, path: "gone.sh", basePath: "gone.sh" }),
    ).toStrictEqual({
      base: "",
      head: "",
    });
  });

  test("a deleted test file is removed again after the replay", () => {
    const made = one();
    made.git("rm", "-q", "tests/TEST-a.sh");
    made.git("commit", "-qm", "delete the test");
    const tree = open(made, { headCommit: made.git("rev-parse", "HEAD") });
    const file = path.join(tree.directory, "tests/TEST-a.sh");
    expect(existsSync(file)).toBe(false);
    const deleted = {
      path: "tests/TEST-a.sh",
      basePath: "tests/TEST-a.sh",
      deleted: true,
    };
    tree.restoreBase(deleted);
    expect(existsSync(file)).toBe(true);
    tree.restoreHead(deleted);
    expect(existsSync(file)).toBe(false);
  });

  test("removes the tree and its registration when disposed", () => {
    const made = one();
    const tree = createReplayWorktree({
      workspaceRoot: made.root,
      baseCommit: made.base,
      headCommit: made.head,
      timeoutMs: 1000,
    });
    expect(made.git("worktree", "list").split("\n")).toHaveLength(2);
    tree.dispose();
    expect(existsSync(tree.directory)).toBe(false);
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("cleans up and rethrows when head cannot be checked out", () => {
    const made = one();
    expect(() => open(made, { headCommit: "0".repeat(40) })).toThrow();
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("links ignored build output and mirrors node_modules", () => {
    const made = one();
    const outside = path.join(
      made.root,
      "..",
      `outside-${path.basename(made.root)}`,
    );
    mkdirSync(outside, { recursive: true });
    // Ignored build output and proof state.
    made.write("dist/out.js", "built\n");
    made.write(".kb/proof/runs/old.json", "{}\n");
    // Installed packages and a workspace package linked into node_modules.
    made.write("node_modules/pkg/index.js", "pkg\n");
    made.write("node_modules/@scope/inner/index.js", "inner\n");
    made.write("node_modules/.pnpm/dep/index.js", "dep\n");
    made.write("packages/own/index.js", "own\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "workspace package");
    const headCommit = made.git("rev-parse", "HEAD");
    mkdirSync(path.join(made.root, "node_modules/@scope"), { recursive: true });
    symlinkSync("../packages/own", path.join(made.root, "node_modules/own"));
    symlinkSync(
      "../../packages/own",
      path.join(made.root, "node_modules/@scope/ws"),
    );
    symlinkSync(".pnpm/dep", path.join(made.root, "node_modules/dep"));
    symlinkSync(outside, path.join(made.root, "node_modules/elsewhere"));
    const tree = open(made, { headCommit });
    const inTree = (...parts: string[]) => path.join(tree.directory, ...parts);
    expect(readFileSync(inTree("dist/out.js"), "utf8")).toBe("built\n");
    expect(lstatSync(inTree("dist")).isSymbolicLink()).toBe(true);
    expect(existsSync(inTree(".kb/proof/runs/old.json"))).toBe(false);
    expect(lstatSync(inTree("node_modules")).isDirectory()).toBe(true);
    expect(readFileSync(inTree("node_modules/pkg/index.js"), "utf8")).toBe(
      "pkg\n",
    );
    expect(
      readFileSync(inTree("node_modules/@scope/inner/index.js"), "utf8"),
    ).toBe("inner\n");
    // Workspace packages resolve inside the replay tree, installed ones to the workspace.
    expect(realpathSync(inTree("node_modules/own"))).toBe(
      realpathSync(inTree("packages/own")),
    );
    expect(realpathSync(inTree("node_modules/@scope/ws"))).toBe(
      realpathSync(inTree("packages/own")),
    );
    expect(realpathSync(inTree("node_modules/dep"))).toBe(
      realpathSync(path.join(made.root, "node_modules/.pnpm/dep")),
    );
    expect(readlinkSync(inTree("node_modules/elsewhere"))).toBe(outside);
    expect(readdirSync(inTree("node_modules/@scope")).sort()).toStrictEqual([
      "inner",
      "ws",
    ]);
    tree.dispose();
    // Disposing removes links, never what they point at.
    expect(readFileSync(path.join(made.root, "dist/out.js"), "utf8")).toBe(
      "built\n",
    );
    expect(
      readFileSync(path.join(made.root, "node_modules/pkg/index.js"), "utf8"),
    ).toBe("pkg\n");
    expect(existsSync(tree.directory)).toBe(false);
  });

  test("leaves a path head already has alone", () => {
    const made = one();
    made.write("later.txt", "tracked at head\n");
    made.git("add", "-f", "later.txt");
    made.git("commit", "-qm", "track later.txt");
    const trackedHead = made.git("rev-parse", "HEAD");
    made.git("rm", "-q", "--cached", "later.txt");
    made.write(
      ".gitignore",
      "node_modules/\ndist/\n.kb/proof/runs/\nlater.txt\n",
    );
    made.git("add", ".gitignore");
    made.git("commit", "-qm", "ignore later.txt");
    const tree = open(made, { headCommit: trackedHead });
    expect(
      lstatSync(path.join(tree.directory, "later.txt")).isSymbolicLink(),
    ).toBe(false);
  });
});

describe("run", () => {
  test("runs the integration for one test and reads its report", async () => {
    const made = one();
    const tree = open(made);
    const run = await tree.run({
      integration: integration("reporting", [
        "node",
        "scripts/run.mjs",
        "report",
      ]),
      testId: "TEST-a",
      testFiles: ["tests/TEST-a.sh"],
    });
    expect(run).toMatchObject({ exitCode: 0, timedOut: false });
    expect(run.report).toMatchObject({
      version: "kibi.proof-test-report.v1",
      tests: [{ test_id: "TEST-a", outcome: "passed" }],
    });
    expect(run.durationMs).toBeGreaterThanOrEqual(0);
  });

  test("keeps the end of the output and leaves no report when there is none", async () => {
    const made = one();
    {
      made.write(
        "scripts/noisy.mjs",
        `console.log("x".repeat(5000) + "THE END"); process.exit(3);\n`,
      );
    }
    made.git("add", "-A");
    made.git("commit", "-qm", "noisy");
    const tree = open(made, { headCommit: made.git("rev-parse", "HEAD") });
    const run = await tree.run({
      integration: integration("plain", ["node", "scripts/noisy.mjs"]),
      testId: "TEST-a",
      testFiles: [],
    });
    expect(run.exitCode).toBe(3);
    expect(run.output.endsWith("THE END\n")).toBe(true);
    expect(run.output.length).toBe(4000);
    expect(run).not.toHaveProperty("report");
  });

  test("passes the proof environment and drops a unit results ledger", async () => {
    const made = one();
    made.write(
      "scripts/env.mjs",
      `console.log(JSON.stringify({ids: process.env.KIBI_PROOF_TEST_IDS, ws: process.env.KIBI_PROOF_WORKSPACE, files: process.env.KIBI_PROOF_SOURCE_FILES, ledger: process.env.KIBI_PROOF_UNIT_RESULTS ?? null, run: process.env.KIBI_PROOF_RUN, certs: process.env.KIBI_PROOF_CERTIFICATES}));\n`,
    );
    made.git("add", "-A");
    made.git("commit", "-qm", "env");
    const previous = process.env.KIBI_PROOF_UNIT_RESULTS;
    process.env.KIBI_PROOF_UNIT_RESULTS = "ledger.json";
    cleanups.push(() => {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_PROOF_UNIT_RESULTS");
      else process.env.KIBI_PROOF_UNIT_RESULTS = previous;
    });
    const tree = open(made, { headCommit: made.git("rev-parse", "HEAD") });
    const run = await tree.run({
      integration: {
        id: "custom",
        producer: "command",
        command: ["node", "scripts/env.mjs"],
        artifact: "out/custom.json",
      },
      testId: "TEST-a",
      testFiles: ["b.ts", "a.ts"],
    });
    const seen = JSON.parse(run.output);
    expect(seen).toMatchObject({
      ids: '["TEST-a"]',
      files: '["a.ts","b.ts"]',
      ledger: null,
      run: "1",
    });
    expect(realpathSync(seen.ws)).toBe(realpathSync(tree.directory));
    expect(seen.certs).toBe(
      path.join(tree.directory, ".kb/proof/runs/certificates/custom"),
    );
  });

  test("stops a run that outlives its timeout", async () => {
    const made = one();
    made.write("scripts/hang.mjs", "setInterval(() => {}, 1000);\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "hang");
    const tree = open(made, {
      headCommit: made.git("rev-parse", "HEAD"),
      timeoutMs: 300,
    });
    const run = await tree.run({
      integration: integration("plain", ["node", "scripts/hang.mjs"]),
      testId: "TEST-a",
      testFiles: [],
    });
    expect(run.timedOut).toBe(true);
    expect(run.exitCode).not.toBe(0);
  });

  test("kills a run that ignores the request to stop", async () => {
    const made = one();
    made.write(
      "scripts/stubborn.mjs",
      'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000);\n',
    );
    made.git("add", "-A");
    made.git("commit", "-qm", "stubborn");
    const tree = open(made, {
      headCommit: made.git("rev-parse", "HEAD"),
      timeoutMs: 300,
      killGraceMs: 100,
    });
    const run = await tree.run({
      integration: integration("plain", ["node", "scripts/stubborn.mjs"]),
      testId: "TEST-a",
      testFiles: [],
    });
    expect(run.timedOut).toBe(true);
  });

  test("stop ends the run in progress and removes the tree", async () => {
    const made = one();
    made.write("scripts/hang.mjs", "setInterval(() => {}, 1000);\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "hang");
    const tree = createReplayWorktree({
      workspaceRoot: made.root,
      baseCommit: made.base,
      headCommit: made.git("rev-parse", "HEAD"),
      timeoutMs: 60_000,
    });
    // Nothing runs yet: stopping only removes the tree.
    const idle = createReplayWorktree({
      workspaceRoot: made.root,
      baseCommit: made.base,
      headCommit: made.head,
      timeoutMs: 60_000,
    });
    idle.stop();
    expect(existsSync(idle.directory)).toBe(false);
    const running = tree.run({
      integration: integration("plain", ["node", "scripts/hang.mjs"]),
      testId: "TEST-a",
      testFiles: [],
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    tree.stop();
    const run = await running;
    expect(run.exitCode).not.toBe(0);
    expect(run.timedOut).toBe(false);
    expect(existsSync(tree.directory)).toBe(false);
  });

  test("reports a command that cannot start", async () => {
    const made = one();
    const tree = open(made);
    const run = await tree.run({
      integration: integration("plain", ["kibi-no-such-command-anywhere"]),
      testId: "TEST-a",
      testFiles: [],
    });
    expect(run.exitCode).toBe(127);
    expect(run.output).toContain("kibi-no-such-command-anywhere");
  });

  test("an unreadable report is no report", async () => {
    const made = one();
    made.write(
      "scripts/bad-report.mjs",
      `import { writeFileSync } from "node:fs"; writeFileSync(process.env.KIBI_PROOF_TEST_REPORT, "not json");\n`,
    );
    made.git("add", "-A");
    made.git("commit", "-qm", "bad report");
    const tree = open(made, { headCommit: made.git("rev-parse", "HEAD") });
    const run = await tree.run({
      integration: integration("plain", ["node", "scripts/bad-report.mjs"]),
      testId: "TEST-a",
      testFiles: [],
    });
    expect(run).not.toHaveProperty("report");
  });
});

describe("signalRun", () => {
  test("signals the process group of a run that leads one", () => {
    const calls: unknown[][] = [];
    const child = { pid: 42, kill: () => calls.push(["child"]) };
    signalRun(child, true, "SIGTERM", (...args) => calls.push(args));
    expect(calls).toStrictEqual([[-42, "SIGTERM"]]);
  });

  test("signals the run itself without a group or a pid", () => {
    const calls: unknown[][] = [];
    const child = { pid: 42, kill: (...args: unknown[]) => calls.push(args) };
    signalRun(child, false, "SIGKILL");
    signalRun({ ...child, pid: undefined }, true, "SIGKILL");
    expect(calls).toStrictEqual([["SIGKILL"], ["SIGKILL"]]);
  });

  test("a run that already ended is not an error", () => {
    const gone = () => {
      throw new Error("ESRCH");
    };
    expect(() =>
      signalRun({ pid: 1, kill: gone }, true, "SIGTERM", gone),
    ).not.toThrow();
  });
});

describe("running inside a Git hook", () => {
  test("withoutRepositoryEnv drops what names the repository being committed", () => {
    expect(
      withoutRepositoryEnv({
        GIT_DIR: "/r/.git",
        GIT_INDEX_FILE: "/r/.git/index",
        GIT_WORK_TREE: "/r",
        GIT_PREFIX: "sub/",
        GIT_AUTHOR_NAME: "keep",
        PATH: "/bin",
      }),
    ).toStrictEqual({ GIT_AUTHOR_NAME: "keep", PATH: "/bin" });
  });

  test("a replay tree is checked out beside the index a hook points at, not into it", () => {
    const made = one();
    const index = path.join(made.root, ".git", "index");
    const before = made.git("ls-files", "-s");
    const saved = { ...process.env };
    process.env.GIT_INDEX_FILE = index;
    process.env.GIT_DIR = path.join(made.root, ".git");
    try {
      const tree = open(made);
      expect(existsSync(path.join(tree.directory, "src", "a.txt"))).toBe(true);
      tree.dispose();
    } finally {
      process.env.GIT_INDEX_FILE = saved.GIT_INDEX_FILE as string;
      process.env.GIT_DIR = saved.GIT_DIR as string;
      if (saved.GIT_INDEX_FILE === undefined)
        Reflect.deleteProperty(process.env, "GIT_INDEX_FILE");
      if (saved.GIT_DIR === undefined)
        Reflect.deleteProperty(process.env, "GIT_DIR");
    }
    expect(made.git("ls-files", "-s")).toBe(before);
    expect(made.git("status", "--porcelain")).toBe("");
  });

  test("the repository's hooks do not run for the replay checkout", () => {
    const made = one();
    const marker = path.join(made.root, "hook-ran");
    const hook = path.join(made.root, ".git", "hooks", "post-checkout");
    writeFileSync(hook, `#!/bin/sh\ntouch "${marker}"\n`);
    chmodSync(hook, 0o755);
    open(made).dispose();
    expect(existsSync(marker)).toBe(false);
  });

  test("stagedCommit puts a given tree on top of the parent without moving a ref", () => {
    const made = one();
    const tree = made.git("rev-parse", `${made.head}^{tree}`);
    const commit = stagedCommit(made.root, made.base, tree);
    expect(made.git("rev-parse", `${commit}^{tree}`)).toBe(tree);
    expect(made.git("rev-parse", `${commit}^`)).toBe(made.base);
    expect(made.git("rev-parse", "HEAD")).toBe(made.head);
  });
});
