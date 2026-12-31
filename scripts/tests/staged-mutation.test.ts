import { describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  DEFAULT_TIMEOUT_SECONDS,
  type Deps,
  type Lane,
  type RunOptions,
  type RunResult,
  commitChange,
  formatSurvivors,
  intersectRanges,
  laneMutates,
  loadLanes,
  main,
  mergeRanges,
  mutateSpecs,
  parseArgs,
  parseDiffHunks,
  parseMergeHeads,
  parseNameStatus,
  parseReport,
  rangeChange,
  realDeps,
  resolveScope,
  runProcess,
  stagedMutation,
  strykerEnv,
  timeoutSeconds,
} from "../staged-mutation";

const ROOT = join(import.meta.dir, "..", "..");

/** Whether a process is alive; a zombie that nothing reaped is not. */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return true;
  }
}

const MAIN: Lane = {
  name: "main",
  mutate: [
    "packages/runtime/src/**/*.ts",
    "!packages/runtime/src/index.ts",
    "packages/cli/src/cli-input.ts",
  ],
  defaultTests: ["packages/runtime/tests/a.test.ts"],
  modules: {
    "packages/cli/src/cli-input.ts": {
      ownerTests: ["packages/cli/tests/cli-input.test.ts"],
      runTests: ["packages/cli/tests/cli-input.test.ts"],
    },
  },
};
const TREE: Lane = {
  name: "treesitter",
  mutate: ["packages/ts/src/references-c.ts"],
  defaultTests: [
    "packages/ts/tests/mutation-c.test.js",
    "packages/ts/tests/x.test.js",
  ],
  modules: {
    "packages/ts/src/references-c.ts": {
      ownerTests: ["packages/ts/tests/mutation-c.test.js"],
      runTests: [
        "packages/ts/tests/mutation-c.test.js",
        "packages/ts/tests/x.test.js",
      ],
    },
  },
};

describe("diff hunks and ranges", () => {
  test("reads the new side of each hunk and skips deletions", () => {
    const diff = [
      "@@ -1,2 +1,3 @@",
      "@@ -10 +11 @@",
      "@@ -20,3 +21,0 @@",
      "@@ -30,0 +40,2 @@ function f() {",
    ].join("\n");
    expect(parseDiffHunks(diff)).toEqual([
      { start: 1, end: 3 },
      { start: 11, end: 11 },
      { start: 40, end: 41 },
    ]);
    expect(parseDiffHunks("")).toEqual([]);
  });

  test("merges overlapping and touching ranges without mutating its input", () => {
    const input = [
      { start: 10, end: 12 },
      { start: 1, end: 3 },
      { start: 4, end: 5 },
      { start: 11, end: 20 },
      { start: 14, end: 15 },
    ];
    expect(mergeRanges(input)).toEqual([
      { start: 1, end: 5 },
      { start: 10, end: 20 },
    ]);
    expect(input[0]).toEqual({ start: 10, end: 12 });
    expect(mergeRanges([])).toEqual([]);
  });

  test("intersects range lists, keeping only lines inside every list", () => {
    expect(intersectRanges([])).toEqual([]);
    expect(
      intersectRanges([
        [
          { start: 5, end: 6 },
          { start: 1, end: 2 },
        ],
      ]),
    ).toEqual([
      { start: 1, end: 2 },
      { start: 5, end: 6 },
    ]);
    expect(
      intersectRanges([
        [
          { start: 1, end: 10 },
          { start: 20, end: 30 },
        ],
        [
          { start: 5, end: 12 },
          { start: 25, end: 25 },
          { start: 31, end: 40 },
        ],
        [
          { start: 1, end: 6 },
          { start: 10, end: 25 },
        ],
      ]),
    ).toEqual([
      { start: 5, end: 6 },
      { start: 10, end: 10 },
      { start: 25, end: 25 },
    ]);
    // Touching but not overlapping ranges share no line.
    expect(
      intersectRanges([[{ start: 1, end: 4 }], [{ start: 5, end: 9 }]]),
    ).toEqual([]);
    // One shared line at either edge is kept.
    expect(
      intersectRanges([[{ start: 1, end: 5 }], [{ start: 5, end: 9 }]]),
    ).toEqual([{ start: 5, end: 5 }]);
  });

  test("reads the commit ids of a MERGE_HEAD file", () => {
    const a = "a".repeat(40);
    const b = "0123456789abcdef".repeat(4);
    expect(parseMergeHeads(undefined)).toEqual([]);
    expect(parseMergeHeads("")).toEqual([]);
    expect(
      parseMergeHeads(`${a}\n ${b} \nnot-a-commit\n${"a".repeat(39)}\n`),
    ).toEqual([a, b]);
    expect(parseMergeHeads(`${"a".repeat(65)}\nx${a}\n${a}x`)).toEqual([]);
  });

  test("formats Stryker line-range specs", () => {
    expect(
      mutateSpecs("a.ts", [
        { start: 3, end: 4 },
        { start: 9, end: 9 },
      ]),
    ).toEqual(["a.ts:3-4", "a.ts:9-9"]);
  });
});

describe("lane scope", () => {
  test("matches the lane globs and their exclusions", () => {
    expect(laneMutates(MAIN, "packages/runtime/src/a/b.ts")).toBe(true);
    expect(laneMutates(MAIN, "packages/runtime/src/index.ts")).toBe(false);
    expect(laneMutates(MAIN, "packages/cli/src/cli-input.ts")).toBe(true);
    expect(laneMutates(MAIN, "packages/cli/src/other.ts")).toBe(false);
  });

  test("scopes a source change to its changed lines and the lane tests", () => {
    const scope = resolveScope(
      [
        "packages/runtime/src/a.ts",
        "packages/cli/src/cli-input.ts",
        "README.md",
      ],
      [MAIN, TREE],
      (file) =>
        file.endsWith("a.ts")
          ? [
              { start: 5, end: 6 },
              { start: 7, end: 9 },
            ]
          : [{ start: 1, end: 1 }],
    );
    expect(scope.notes).toEqual([]);
    expect(scope.lanes).toEqual([
      {
        lane: "main",
        mutate: [
          "packages/cli/src/cli-input.ts:1-1",
          "packages/runtime/src/a.ts:5-9",
        ],
        tests: [
          "packages/cli/tests/cli-input.test.ts",
          "packages/runtime/tests/a.test.ts",
        ],
        modules: ["packages/cli/src/cli-input.ts", "packages/runtime/src/a.ts"],
      },
    ]);
  });

  test("a file with no changed lines is not in scope", () => {
    const scope = resolveScope(["packages/runtime/src/a.ts"], [MAIN], () => []);
    expect(scope).toEqual({ lanes: [], notes: [] });
  });

  test("keeps the parts of one module on different shards", () => {
    // 1000 one-line statements make two parts of 500 lines, and another module
    // has 600 changed lines: by lines alone both parts would share a shard.
    const sourceOf = () => "const a = 1;\n".repeat(1000);
    const shards = [1, 2].map((index) =>
      resolveScope(
        ["packages/runtime/src/a.ts", "packages/cli/tests/cli-input.test.ts"],
        [MAIN],
        () => [{ start: 1, end: 600 }],
        { shard: { index, total: 2 }, sourceOf },
      ).lanes.flatMap((lane) => lane.mutate),
    );
    expect(shards).toEqual([
      [
        "packages/cli/src/cli-input.ts:501-1000",
        "packages/runtime/src/a.ts:1-600",
      ],
      ["packages/cli/src/cli-input.ts:1-500"],
    ]);
  });

  test("a changed test of an explicit module mutates the whole module", () => {
    const scope = resolveScope(
      ["packages/cli/tests/cli-input.test.ts", "packages/cli/src/cli-input.ts"],
      [MAIN],
      () => [{ start: 3, end: 4 }],
    );
    expect(scope.lanes).toEqual([
      {
        lane: "main",
        mutate: ["packages/cli/src/cli-input.ts"],
        tests: ["packages/cli/tests/cli-input.test.ts"],
        modules: ["packages/cli/src/cli-input.ts"],
      },
    ]);
  });

  test("a treesitter test mutates its reader but runs every lane test", () => {
    const scope = resolveScope(
      ["packages/ts/tests/mutation-c.test.js"],
      [MAIN, TREE],
      () => [],
    );
    expect(scope.lanes).toEqual([
      {
        lane: "treesitter",
        mutate: ["packages/ts/src/references-c.ts"],
        tests: [
          "packages/ts/tests/mutation-c.test.js",
          "packages/ts/tests/x.test.js",
        ],
        modules: ["packages/ts/src/references-c.ts"],
      },
    ]);
  });

  test("keeps the lane's own test order, which decides when modules load", () => {
    const order = ["packages/ts/tests/z-first.test.js", TREE.defaultTests[0]];
    const module = "packages/ts/src/references-c.ts";
    const lane: Lane = {
      ...TREE,
      modules: {
        [module]: {
          ownerTests: ["packages/ts/tests/mutation-c.test.js"],
          runTests: order as string[],
        },
      },
    };
    const scope = resolveScope([module], [lane], () => [{ start: 1, end: 1 }]);
    expect(scope.lanes[0]?.tests).toEqual(order as string[]);
  });

  test("orders the tests as the dispatched lane does when it sets an order", () => {
    const module = "packages/ts/src/references-c.ts";
    const lane: Lane = {
      ...TREE,
      orderTests: (tests) => [...tests].sort(),
      modules: {
        [module]: { ownerTests: [], runTests: ["t/z.test.ts", "t/a.test.ts"] },
      },
    };
    const scope = resolveScope([module], [lane], () => [{ start: 1, end: 1 }]);
    expect(scope.lanes[0]?.tests).toEqual(["t/a.test.ts", "t/z.test.ts"]);
  });

  test("the main lane's commit check and dispatched run order tests alike", async () => {
    const [main] = await loadLanes(ROOT);
    const module = Object.entries(main?.modules ?? {}).find(
      ([, { runTests }]) =>
        runTests.length > 1 && `${runTests}` !== `${[...runTests].sort()}`,
    )?.[0];
    const unit = module ?? "packages/cli/src/cli-input.ts";
    const scope = resolveScope([unit], [main as Lane], () => [
      { start: 1, end: 1 },
    ]);
    const { testFilesFor, MUTATION_SHARDS } = await import(
      join(ROOT, "stryker.conf.mjs")
    );
    const shard = MUTATION_SHARDS.findIndex((units: string[]) =>
      units.includes(unit),
    );
    const dispatched: string[] = testFilesFor(
      String(shard < 0 ? MUTATION_SHARDS.length + 1 : shard + 1),
    );
    const staged = (scope.lanes[0]?.tests ?? []).map((test) => `./${test}`);
    expect(dispatched.filter((test) => staged.includes(test))).toEqual(staged);
  });

  test("a changed test of a whole package is not expanded, and says so", () => {
    const scope = resolveScope(
      ["packages/runtime/tests/a.test.ts", "packages/ts/tests/x.test.js"],
      [MAIN, TREE],
      () => [],
    );
    expect(scope.lanes).toEqual([]);
    expect(scope.notes).toHaveLength(2);
    expect(scope.notes[0]).toContain("packages/runtime/tests/a.test.ts");
    expect(scope.notes[0]).toContain("not expanded to the whole package");
  });
});

describe("environment", () => {
  test("reads the time cap, falling back to the default", () => {
    expect(timeoutSeconds({})).toBe(DEFAULT_TIMEOUT_SECONDS);
    expect(timeoutSeconds({ KIBI_STAGED_MUTATION_TIMEOUT: "30" })).toBe(30);
    expect(timeoutSeconds({ KIBI_STAGED_MUTATION_TIMEOUT: "0" })).toBe(900);
    expect(timeoutSeconds({ KIBI_STAGED_MUTATION_TIMEOUT: "-5" })).toBe(900);
    expect(timeoutSeconds({ KIBI_STAGED_MUTATION_TIMEOUT: "soon" })).toBe(900);
  });

  test("drops the GIT_ variables a hook sets, so fixture repositories stay isolated", () => {
    const env = strykerEnv(
      {
        PATH: "/bin",
        HOME: "/home/x",
        GIT_INDEX_FILE: "/repo/.git/index.lock",
        GIT_DIR: "/repo/.git",
        GIT_WORK_TREE: "/repo",
        GIT_AUTHOR_NAME: "a",
      },
      { lane: "main", mutate: [], tests: [], modules: [] },
      ".stryker-tmp-x",
    );
    expect(Object.keys(env).filter((name) => name.startsWith("GIT_"))).toEqual(
      [],
    );
    expect(env).toMatchObject({ PATH: "/bin", HOME: "/home/x" });
  });

  test("passes the scope to the config and drops the shard selection", () => {
    const env = strykerEnv(
      { PATH: "/bin", MUTATION_SHARD: "2", MCP_MUTATION_SHARD: "3" },
      {
        lane: "mcp",
        mutate: ["a.ts:1-2"],
        tests: ["t.test.ts"],
        modules: ["a.ts"],
      },
      ".stryker-tmp-x",
    );
    expect(env).toMatchObject({
      PATH: "/bin",
      MUTATION_SHARD: undefined,
      MCP_MUTATION_SHARD: undefined,
      KIBI_STAGED_MUTATION_LANE: "mcp",
      KIBI_STAGED_MUTATION_MUTATE: '["a.ts:1-2"]',
      KIBI_STAGED_MUTATION_TESTS: '["t.test.ts"]',
      KIBI_STAGED_MUTATION_TEMP_DIR: ".stryker-tmp-x",
    });
  });
});

describe("report", () => {
  const mutant = (
    status: string,
    line: number,
    mutatorName = "M",
    replacement?: string,
  ) => ({ status, mutatorName, replacement, location: { start: { line } } });

  test("collects survivors and uncovered mutants, in file and line order", () => {
    const summary = parseReport(
      JSON.stringify({
        files: {
          "b.ts": {
            mutants: [mutant("Killed", 1), mutant("Survived", 9, "A", "x")],
          },
          "a.ts": {
            mutants: [
              mutant("NoCoverage", 4, "Z"),
              mutant("Survived", 4, "B", "y"),
              mutant("Timeout", 2),
              mutant("Survived", 1, "B"),
            ],
          },
        },
      }),
    );
    expect(summary.total).toBe(6);
    expect(
      summary.survivors.map((m) => `${m.file}:${m.line}:${m.mutator}`),
    ).toEqual(["a.ts:1:B", "a.ts:4:B", "a.ts:4:Z", "b.ts:9:A"]);
    expect(summary.survivors[0]?.replacement).toBe("");
  });

  test("an empty report has no mutants", () => {
    expect(parseReport("{}")).toEqual({ total: 0, survivors: [] });
  });

  test("formats each survivor and the hint", () => {
    const lines = formatSurvivors([
      {
        file: "a.ts",
        line: 3,
        mutator: "M",
        replacement: "a\n   b",
        status: "Survived",
      },
      {
        file: "a.ts",
        line: 4,
        mutator: "N",
        replacement: "x".repeat(200),
        status: "NoCoverage",
      },
    ]);
    expect(lines[0]).toBe("  a.ts:3  M  -> a b");
    expect(lines[1]).toContain("a.ts:4  N  (no test covers it) -> ");
    expect(lines[1]?.endsWith("...")).toBe(true);
    expect(lines[1]?.length).toBeLessThan(150);
    expect(lines[2]).toContain("no test asserts the behaviour");
  });
});

describe("runProcess", () => {
  const base = {
    cwd: ROOT,
    env: { PATH: process.env.PATH },
    timeoutMs: 10_000,
  };

  test("captures output and the exit code", async () => {
    const result = await runProcess({
      ...base,
      command: "sh",
      args: ["-c", "echo out; echo err >&2; exit 3"],
    });
    expect(result.code).toBe(3);
    expect(result.timedOut).toBe(false);
    expect(result.output).toContain("out");
    expect(result.output).toContain("err");
  });

  test("kills the whole process group at the time cap", async () => {
    const dir = mkdtempSync(join(tmpdir(), "staged-mutation-"));
    try {
      const started = Date.now();
      const result = await runProcess({
        ...base,
        timeoutMs: 200,
        command: "sh",
        args: ["-c", `sleep 30 & echo $! > ${dir}/pid; wait`],
      });
      expect(result.timedOut).toBe(true);
      expect(Date.now() - started).toBeLessThan(10_000);
      const pid = Number(readFileSync(join(dir, "pid"), "utf8"));
      await Bun.sleep(100);
      expect(isRunning(pid)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("sends SIGKILL to a group that ignores SIGTERM", async () => {
    const dir = mkdtempSync(join(tmpdir(), "staged-mutation-"));
    try {
      const result = await runProcess({
        ...base,
        timeoutMs: 200,
        killGraceMs: 100,
        command: "sh",
        args: [
          "-c",
          `trap '' TERM; (trap '' TERM; sleep 30) & echo $! > ${dir}/pid; while true; do sleep 1; done`,
        ],
      });
      expect(result.timedOut).toBe(true);
      const pid = Number(readFileSync(join(dir, "pid"), "utf8"));
      await Bun.sleep(100);
      expect(isRunning(pid)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a group that is already gone is not an error", async () => {
    const signals: string[] = [];
    const result = await runProcess({
      ...base,
      timeoutMs: 50,
      killGraceMs: 20,
      kill: (pid, signal) => {
        signals.push(signal);
        process.kill(pid, signal);
        throw new Error("ESRCH");
      },
      command: "sh",
      args: ["-c", "sleep 30"],
    });
    expect(result.timedOut).toBe(true);
    await Bun.sleep(60);
    expect(signals[0]).toBe("SIGTERM");
  });

  test("reports a command that cannot start", async () => {
    const result = await runProcess({
      ...base,
      command: "/nonexistent/stryker",
      args: [],
    });
    expect(result.code).toBeNull();
    expect(result.output).toContain("ENOENT");
  });
});

describe("commitChange", () => {
  test("an ordinary commit is read against HEAD", () => {
    const calls: string[] = [];
    const change = commitChange((args) => {
      calls.push(args.join(" "));
      return args.includes("--cached") ? "a.ts\0b.ts\0" : "@@ -1,0 +2,3 @@\n";
    }, []);
    expect(change.merge).toBe(false);
    expect(change.files).toEqual(["a.ts", "b.ts"]);
    expect(change.rangesOf("a.ts")).toEqual([{ start: 2, end: 4 }]);
    expect(calls).toEqual([
      "diff --cached --name-only -z --diff-filter=ACMR HEAD",
      "diff -U0 --no-color --no-ext-diff HEAD -- a.ts",
    ]);
  });

  test("reads name-status entries, keeping a rename's old path", () => {
    expect(parseNameStatus("")).toEqual([]);
    expect(
      parseNameStatus(
        "M\0a.ts\0R087\0old.ts\0new.ts\0C100\0src.ts\0copy.ts\0A\0b.ts\0R100\0x.ts\0y.ts\0",
      ),
    ).toEqual([
      { path: "a.ts" },
      { path: "new.ts", from: "old.ts" },
      { path: "copy.ts" },
      { path: "b.ts" },
      { path: "y.ts", from: "x.ts", same: true },
    ]);
  });

  test("on a merge, a file renamed on one side is compared with its old path there", () => {
    const merged = "b".repeat(40);
    for (const [renamedIn, editedIn] of [
      [merged, "HEAD"],
      ["HEAD", merged],
    ] as const) {
      const calls: string[] = [];
      const change = commitChange(
        (args) => {
          calls.push(args.join(" "));
          const base = args.includes("--")
            ? args[args.indexOf("--") - 1]
            : args[args.length - 1];
          if (args.includes("--name-only")) return "moved.ts\0";
          if (args.includes("--name-status"))
            return base === renamedIn
              ? "R096\0model.ts\0moved.ts\0"
              : "M\0moved.ts\0";
          const paths = args.slice(args.indexOf("--") + 1);
          // The other side's lines differ from the side that did not write them.
          if (base === editedIn) return "@@ -83,0 +84,3 @@\n";
          // Against its old path the renamed side matches; against the new
          // path alone the whole file would look added.
          return paths.length === 2 ? "" : "@@ -0,0 +1,86 @@\n";
        },
        [merged],
      );
      expect(change.files).toEqual(["moved.ts"]);
      expect(change.rangesOf("moved.ts")).toEqual([]);
      expect(calls).toContain(
        `diff -U0 --no-color --no-ext-diff -M ${renamedIn} -- model.ts moved.ts`,
      );
    }
  });

  test("on a merge, a file only renamed relative to a parent does not differ from it", () => {
    const merged = "c".repeat(40);
    for (const renamedIn of [merged, "HEAD"]) {
      const change = commitChange(
        (args) => {
          const base = args[args.length - 1];
          if (args.includes("--name-only")) return "moved.test.ts\0";
          return base === renamedIn
            ? "R100\0old.test.ts\0moved.test.ts\0"
            : "M\0moved.test.ts\0";
        },
        [merged],
      );
      expect(change.files).toEqual([]);
    }
  });

  test("a merge with nothing staged does not diff against the merged commits", () => {
    const calls: string[] = [];
    const change = commitChange(
      (args) => {
        calls.push(args.join(" "));
        return "";
      },
      ["a".repeat(40)],
    );
    expect(change.merge).toBe(true);
    expect(change.files).toEqual([]);
    expect(calls).toEqual([
      "diff --cached --name-only -z --diff-filter=ACMR HEAD",
    ]);
  });
});

describe("rangeChange", () => {
  const MERGE_BASE = "0123456789abcdef0123456789abcdef01234567";

  test("reads the files and lines changed since the merge base, not since the base tip", () => {
    const calls: string[] = [];
    const change = rangeChange((args) => {
      calls.push(args.join(" "));
      if (args[0] === "merge-base") return `${MERGE_BASE}\n`;
      return args.includes("--name-only")
        ? "a.ts\0b.ts\0"
        : "@@ -1,0 +2,3 @@\n@@ -9 +11 @@\n";
    }, "origin/develop");
    expect(change.merge).toBe(false);
    expect(change.mergeBase).toBe(MERGE_BASE);
    expect(change.files).toEqual(["a.ts", "b.ts"]);
    expect(change.rangesOf("a.ts")).toEqual([
      { start: 2, end: 4 },
      { start: 11, end: 11 },
    ]);
    expect(calls).toEqual([
      "merge-base origin/develop HEAD",
      `diff --name-only -z --diff-filter=ACMR ${MERGE_BASE} HEAD`,
      `diff -U0 --no-color --no-ext-diff ${MERGE_BASE} HEAD -- a.ts`,
    ]);
  });

  test("a branch that only merged its base has no changed file", () => {
    const change = rangeChange(
      (args) => (args[0] === "merge-base" ? MERGE_BASE : ""),
      "origin/develop",
    );
    expect(change.files).toEqual([]);
  });

  test("refuses an empty merge base", () => {
    expect(() => rangeChange(() => "\n", "origin/develop")).toThrow(
      "git merge-base origin/develop HEAD printed nothing",
    );
  });
});

describe("branch check (--base)", () => {
  const MERGE_BASE = "fedcba9876543210fedcba9876543210fedcba98";
  const REPORT = (status: string) =>
    JSON.stringify({
      files: {
        "packages/runtime/src/a.ts": {
          mutants: [
            {
              status,
              mutatorName: "EqualityOperator",
              replacement: "a >= b",
              location: { start: { line: 5 } },
            },
          ],
        },
      },
    });

  function branch(
    options: {
      env?: Record<string, string | undefined>;
      files?: string[];
      hunks?: string;
      report?: string;
      code?: number;
      lines?: Record<string, number>;
    } = {},
  ) {
    const logs: string[] = [];
    const calls: string[] = [];
    const runs: RunOptions[] = [];
    let loaded = 0;
    const deps: Deps = {
      env: options.env ?? {},
      root: "/repo",
      git: (args) => {
        calls.push(args.join(" "));
        if (args[0] === "merge-base") return `${MERGE_BASE}\n`;
        if (args.includes("--name-only")) {
          return `${(options.files ?? []).join("\0")}\0`;
        }
        return options.hunks ?? "@@ -4,0 +5,2 @@\n";
      },
      readSource: (file) => "line\n".repeat(options.lines?.[file] ?? 10),
      loadLanes: async () => {
        loaded += 1;
        return [MAIN, TREE];
      },
      mergeHeads: () => {
        throw new Error("a branch check does not read MERGE_HEAD");
      },
      run: async (run) => {
        runs.push(run);
        return { code: options.code ?? 0, timedOut: false, output: "" };
      },
      readReport: () => options.report ?? REPORT("Killed"),
      clean: () => {},
      removeSandbox: () => {},
      now: () => 1_000,
      log: (line) => logs.push(line),
    };
    return { deps, logs, calls, runs, loaded: () => loaded };
  }

  test("a branch that changes no file passes without loading the lanes", async () => {
    const h = branch({ files: [] });
    expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(0);
    expect(h.logs).toEqual([
      `staged mutation: checking the lines changed since ${MERGE_BASE.slice(0, 12)}, the merge base with origin/develop (0 file(s))`,
      "staged mutation: no changed file to mutate",
    ]);
    expect(h.loaded()).toBe(0);
    expect(h.runs).toEqual([]);
  });

  test("a branch that changes no gated module passes without starting Stryker", async () => {
    const h = branch({ files: ["README.md", "docs/x.md"] });
    expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(0);
    expect(h.logs.at(-1)).toBe(
      "staged mutation: no changed line in a module a lane gates",
    );
    expect(h.runs).toEqual([]);
  });

  test("mutates the branch's changed lines of a gated module and passes when all are killed", async () => {
    const h = branch({ files: ["packages/runtime/src/a.ts", "README.md"] });
    expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(0);
    expect(h.runs).toHaveLength(1);
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE).toBe(
      '["packages/runtime/src/a.ts:5-6"]',
    );
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_TESTS).toBe(
      '["packages/runtime/tests/a.test.ts"]',
    );
    expect(h.calls.some((call) => call.includes("--cached"))).toBe(false);
    expect(h.logs.at(-1)).toMatch(
      /^staged mutation: 1 module\(s\), 1 mutant\(s\), all killed/,
    );
  });

  test("a changed test of an explicit module mutates the whole module", async () => {
    const h = branch({ files: ["packages/cli/tests/cli-input.test.ts"] });
    expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(0);
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE).toBe(
      '["packages/cli/src/cli-input.ts"]',
    );
  });

  for (const status of ["Survived", "NoCoverage"]) {
    test(`fails on a ${status} mutant and names it`, async () => {
      const h = branch({
        files: ["packages/runtime/src/a.ts"],
        report: REPORT(status),
        code: 1,
      });
      expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(1);
      const text = h.logs.join("\n");
      expect(text).toContain("1 mutant(s) survived in the changed lines");
      expect(text).toContain("packages/runtime/src/a.ts:5  EqualityOperator");
    });
  }

  test("is not skipped by KIBI_STAGED_MUTATION=0, which opts out of the commit-time check only", async () => {
    const h = branch({
      env: { KIBI_STAGED_MUTATION: "0" },
      files: ["packages/runtime/src/a.ts"],
      report: REPORT("Survived"),
      code: 1,
    });
    expect(await stagedMutation(h.deps, { base: "origin/develop" })).toBe(1);
    expect(h.runs).toHaveLength(1);
  });

  test("main fails closed when the merge base cannot be found", async () => {
    const h = branch();
    const logs: string[] = [];
    const code = await main(
      "/repo",
      {
        ...h.deps,
        git: () => {
          throw new Error("no merge base");
        },
        log: (line) => logs.push(line),
      },
      ["--base", "origin/develop"],
    );
    expect(code).toBe(1);
    expect(logs[0]).toContain("no merge base");
  });

  test("main passes the base ref from the command line", async () => {
    const h = branch({ files: [] });
    expect(await main("/repo", h.deps, ["--base", "origin/develop"])).toBe(0);
    expect(h.calls[0]).toBe("merge-base origin/develop HEAD");
  });

  test("reads --base <ref> and --shard <i/n>, or nothing, and rejects anything else", () => {
    expect(parseArgs([])).toEqual({});
    expect(parseArgs(["--base", "origin/develop"])).toEqual({
      base: "origin/develop",
    });
    expect(parseArgs(["--shard", "2/4"])).toEqual({
      shard: { index: 2, total: 4 },
    });
    expect(parseArgs(["--base", "origin/develop", "--shard", "1/4"])).toEqual({
      base: "origin/develop",
      shard: { index: 1, total: 4 },
    });
    expect(parseArgs(["--shard", "4/4", "--base", "origin/develop"])).toEqual({
      base: "origin/develop",
      shard: { index: 4, total: 4 },
    });
    for (const argv of [
      ["--base"],
      ["--base", ""],
      ["--base", "a", "b"],
      ["--base", "a", "--base", "b"],
      ["--shard"],
      ["--shard", "0/4"],
      ["--shard", "5/4"],
      ["--shard", "1/0"],
      ["--shard", "a/b"],
      ["--shard", "1/4", "--shard", "2/4"],
      ["origin/develop"],
      ["--bass", "a"],
    ]) {
      expect(() => parseArgs(argv)).toThrow("usage: staged-mutation.ts");
    }
  });

  test("splits a long whole-file module over the shards, only in a sharded run", async () => {
    const files = [
      "packages/runtime/src/a.ts",
      "packages/cli/tests/cli-input.test.ts",
    ];
    const lines = { "packages/cli/src/cli-input.ts": 2000 };
    const mutated = async (shard?: { index: number; total: number }) => {
      const h = branch({ files, lines });
      await stagedMutation(h.deps, { base: "origin/develop", shard });
      return JSON.parse(
        h.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string,
      ) as string[];
    };
    // Without a shard the module is mutated as one file.
    expect(await mutated()).toEqual([
      "packages/cli/src/cli-input.ts",
      "packages/runtime/src/a.ts:5-6",
    ]);
    // 2000 one-line statements make three parts.
    const split = branch({ files, lines });
    const scopes: string[][] = [];
    for (const index of [1, 2, 3]) {
      split.runs.length = 0;
      await stagedMutation(split.deps, {
        base: "origin/develop",
        shard: { index, total: 3 },
      });
      scopes.push(
        JSON.parse(
          split.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string,
        ) as string[],
      );
    }
    expect(scopes.flat().sort()).toEqual([
      "packages/cli/src/cli-input.ts:1-667",
      "packages/cli/src/cli-input.ts:1335-2000",
      "packages/cli/src/cli-input.ts:668-1334",
      "packages/runtime/src/a.ts:5-6",
    ]);
    // The small ranged module joins the shard with the fewest lines.
    expect(scopes.map((scope) => scope.length).sort()).toEqual([1, 1, 2]);
  });

  test("shards scoped modules, the largest first, and exits 0 on an empty shard", async () => {
    const files = [
      "packages/runtime/src/a.ts",
      "packages/runtime/src/b.ts",
      "packages/cli/tests/cli-input.test.ts",
    ];
    const h1 = branch({ files });
    const h2 = branch({ files });
    const h3 = branch({ files });
    const h4 = branch({ files });
    expect(
      await stagedMutation(h1.deps, {
        base: "origin/develop",
        shard: { index: 1, total: 4 },
      }),
    ).toBe(0);
    expect(
      await stagedMutation(h2.deps, {
        base: "origin/develop",
        shard: { index: 2, total: 4 },
      }),
    ).toBe(0);
    expect(
      await stagedMutation(h3.deps, {
        base: "origin/develop",
        shard: { index: 3, total: 4 },
      }),
    ).toBe(0);
    expect(
      await stagedMutation(h4.deps, {
        base: "origin/develop",
        shard: { index: 4, total: 4 },
      }),
    ).toBe(0);
    // The whole-file module is the largest and goes to shard 1; the ranged modules go to shards 2 and 3; shard 4 is empty.
    expect(
      JSON.parse(h1.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string),
    ).toEqual(["packages/cli/src/cli-input.ts"]);
    expect(
      JSON.parse(h2.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string),
    ).toEqual(["packages/runtime/src/a.ts:5-6"]);
    expect(
      JSON.parse(h3.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string),
    ).toEqual(["packages/runtime/src/b.ts:5-6"]);
    expect(h4.runs).toEqual([]);
    expect(h4.logs).toContain(
      "staged mutation: shard 4/4 has nothing to mutate",
    );
  });
});

describe("stagedMutation", () => {
  const REPORT = JSON.stringify({
    files: {
      "packages/runtime/src/a.ts": {
        mutants: [
          {
            status: "Killed",
            mutatorName: "M",
            location: { start: { line: 5 } },
          },
        ],
      },
    },
  });

  function harness(
    options: {
      env?: Record<string, string | undefined>;
      staged?: string[];
      report?: string | undefined;
      result?: Partial<RunResult>;
      lanes?: Lane[];
      /** Commits being merged; a merge is in progress when non-empty. */
      mergeHeads?: string[];
      /** Staged files against a merged commit, by commit. */
      stagedAgainst?: Record<string, string[]>;
      /** `git diff -U0` text against a commit, by commit. */
      hunksAgainst?: Record<string, string>;
    } = {},
  ) {
    const logs: string[] = [];
    const runs: RunOptions[] = [];
    const calls: string[] = [];
    let clock = 1_000;
    const deps: Deps = {
      env: options.env ?? {},
      root: "/repo",
      git: (args) => {
        calls.push(args.join(" "));
        if (args.includes("--cached")) {
          const base = args[args.length - 1] as string;
          const files = options.stagedAgainst?.[base] ?? options.staged ?? [];
          if (args.includes("--name-status"))
            return `${files.map((file) => `M\0${file}`).join("\0")}\0`;
          return `${files.join("\0")}\0`;
        }
        const base = args[args.indexOf("--") - 1] as string;
        return options.hunksAgainst?.[base] ?? "@@ -4,0 +5,2 @@\n";
      },
      readSource: () => "",
      loadLanes: async () => options.lanes ?? [MAIN, TREE],
      mergeHeads: () => options.mergeHeads ?? [],
      run: async (run) => {
        runs.push(run);
        clock += 2_000;
        return { code: 0, timedOut: false, output: "", ...options.result };
      },
      readReport: () => ("report" in options ? options.report : REPORT),
      clean: (dir) => calls.push(`clean ${dir}`),
      removeSandbox: (dir) => calls.push(`remove ${dir}`),
      now: () => clock,
      log: (line) => logs.push(line),
    };
    return { deps, logs, runs, calls };
  }

  test("skips with a notice when opted out", async () => {
    const h = harness({
      env: { KIBI_STAGED_MUTATION: "0" },
      staged: ["packages/runtime/src/a.ts"],
    });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.logs).toEqual([
      "staged mutation check skipped (KIBI_STAGED_MUTATION=0)",
    ]);
    expect(h.calls).toEqual([]);
  });

  test("exits quietly with nothing staged or nothing in scope", async () => {
    const none = harness({ staged: [] });
    expect(await stagedMutation(none.deps)).toBe(0);
    expect(none.logs).toEqual([]);

    const docs = harness({ staged: ["README.md"] });
    expect(await stagedMutation(docs.deps)).toBe(0);
    expect(docs.logs).toEqual([]);
    expect(docs.runs).toEqual([]);
  });

  test("on a merge, checks only files and lines that differ from every parent", async () => {
    const merged = "b".repeat(40);
    const h = harness({
      mergeHeads: [merged],
      staged: [
        "packages/runtime/src/a.ts",
        "packages/runtime/src/from-develop.ts",
        "packages/cli/tests/decision-firmness.test.ts",
      ],
      stagedAgainst: { [merged]: ["packages/runtime/src/a.ts", "README.md"] },
      hunksAgainst: {
        HEAD: "@@ -4,0 +5,6 @@\n@@ -30 +35 @@\n",
        [merged]: "@@ -8,0 +9,4 @@\n",
      },
    });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.logs[0]).toBe(
      "staged mutation: merge commit, checking only what differs from every parent (1 file(s))",
    );
    expect(h.runs).toHaveLength(1);
    expect(
      JSON.parse(h.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string),
    ).toEqual(["packages/runtime/src/a.ts:9-10"]);
    expect(h.calls).toContain(
      `diff --cached --name-status -z -M --diff-filter=ACMR ${merged}`,
    );
    expect(h.calls).toContain(
      `diff -U0 --no-color --no-ext-diff -M ${merged} -- packages/runtime/src/a.ts`,
    );
  });

  test("a merge that differs from no parent's files exits without loading the lanes", async () => {
    const merged = "c".repeat(40);
    const h = harness({
      mergeHeads: [merged],
      staged: ["packages/runtime/src/a.ts"],
      stagedAgainst: { [merged]: [] },
      lanes: [],
    });
    h.deps.loadLanes = async () => {
      throw new Error("lanes loaded");
    };
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.logs).toEqual([
      "staged mutation: merge commit, checking only what differs from every parent (0 file(s))",
    ]);
    expect(h.runs).toEqual([]);
  });

  test("a merge whose changed lines all come from one parent starts no Stryker", async () => {
    const one = "d".repeat(40);
    const two = "e".repeat(40);
    const h = harness({
      mergeHeads: [one, two],
      staged: ["packages/runtime/src/a.ts"],
      hunksAgainst: {
        HEAD: "@@ -4,0 +5,6 @@\n",
        [one]: "@@ -4,0 +5,6 @@\n",
        [two]: "@@ -20,0 +21,2 @@\n",
      },
    });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.runs).toEqual([]);
    expect(
      h.calls.filter((call) => call.startsWith("diff --cached --name-status")),
    ).toHaveLength(3);
  });

  test("a merge's test-file change expands its module only when it differs from every parent", async () => {
    const merged = "f".repeat(40);
    const lanes = [MAIN];
    const test = "packages/cli/tests/cli-input.test.ts";
    const fromDevelop = harness({
      lanes,
      mergeHeads: [merged],
      staged: [test],
      stagedAgainst: { [merged]: [] },
    });
    expect(await stagedMutation(fromDevelop.deps)).toBe(0);
    expect(fromDevelop.runs).toEqual([]);

    const resolved = harness({
      lanes,
      mergeHeads: [merged],
      staged: [test],
      stagedAgainst: { [merged]: [test] },
    });
    expect(await stagedMutation(resolved.deps)).toBe(0);
    expect(
      JSON.parse(resolved.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE as string),
    ).toEqual(["packages/cli/src/cli-input.ts"]);
  });

  test("an ordinary commit diffs only against HEAD and logs no merge line", async () => {
    const h = harness({ staged: ["packages/runtime/src/a.ts"] });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.logs.some((line) => line.includes("merge commit"))).toBe(false);
    expect(
      h.calls
        .filter((call) => call.startsWith("diff"))
        .map((c) => c.split(" ").at(-1)),
    ).toEqual(["HEAD", "packages/runtime/src/a.ts"]);
  });

  test("prints the whole-package test note and does not start Stryker", async () => {
    const h = harness({ staged: ["packages/runtime/tests/a.test.ts"] });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.logs).toHaveLength(1);
    expect(h.logs[0]).toContain("not expanded to the whole package");
    expect(h.runs).toEqual([]);
  });

  test("runs one Stryker per lane and reports the summary", async () => {
    const h = harness({
      staged: ["packages/runtime/src/a.ts", "packages/ts/src/references-c.ts"],
    });
    expect(await stagedMutation(h.deps)).toBe(0);
    expect(h.runs).toHaveLength(2);
    expect(h.runs[0]).toMatchObject({
      command: "/repo/node_modules/.bin/stryker",
      args: ["run", "stryker.staged.conf.mjs"],
      cwd: "/repo",
    });
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_LANE).toBe("main");
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_MUTATE).toBe(
      '["packages/runtime/src/a.ts:5-6"]',
    );
    expect(h.runs[1]?.env.KIBI_STAGED_MUTATION_LANE).toBe("treesitter");
    expect(h.runs[0]?.env.KIBI_STAGED_MUTATION_TEMP_DIR).not.toBe(
      h.runs[1]?.env.KIBI_STAGED_MUTATION_TEMP_DIR,
    );
    expect(h.calls.filter((c) => c.startsWith("remove"))).toHaveLength(2);
    expect(h.logs.at(-1)).toMatch(
      /^staged mutation: 2 module\(s\), 2 mutant\(s\), all killed \(\d+\.\d+s\)$/,
    );
  });

  test("blocks on a surviving mutant and lists it", async () => {
    const report = JSON.stringify({
      files: {
        "packages/runtime/src/a.ts": {
          mutants: [
            {
              status: "Survived",
              mutatorName: "EqualityOperator",
              replacement: "a >= b",
              location: { start: { line: 5 } },
            },
          ],
        },
      },
    });
    const h = harness({
      staged: ["packages/runtime/src/a.ts"],
      report,
      result: { code: 1 },
    });
    expect(await stagedMutation(h.deps)).toBe(1);
    const text = h.logs.join("\n");
    expect(text).toContain("1 mutant(s) survived");
    expect(text).toContain(
      "packages/runtime/src/a.ts:5  EqualityOperator  -> a >= b",
    );
    expect(text).not.toContain("all killed");
  });

  test("fails closed when Stryker fails without a surviving mutant", async () => {
    const h = harness({
      staged: ["packages/runtime/src/a.ts"],
      result: { code: 2, output: "boom" },
    });
    expect(await stagedMutation(h.deps)).toBe(1);
    expect(h.logs.join("\n")).toContain("exited 2 with no surviving mutant");
    expect(h.logs.join("\n")).toContain("boom");
  });

  test("fails closed when Stryker leaves no report", async () => {
    const h = harness({
      staged: ["packages/runtime/src/a.ts"],
      report: undefined,
      result: { code: 1, output: "dry run failed" },
    });
    expect(await stagedMutation(h.deps)).toBe(1);
    expect(h.logs.join("\n")).toContain("failed without a report (exit 1)");
    expect(h.logs.join("\n")).toContain("dry run failed");
  });

  test("fails closed at the time cap and names the modules", async () => {
    const h = harness({
      env: { KIBI_STAGED_MUTATION_TIMEOUT: "5" },
      staged: ["packages/runtime/src/a.ts", "packages/ts/src/references-c.ts"],
      result: { timedOut: true, code: null },
    });
    expect(await stagedMutation(h.deps)).toBe(1);
    expect(h.runs).toHaveLength(1);
    expect(h.runs[0]?.timeoutMs).toBe(5000);
    const text = h.logs.join("\n");
    expect(text).toContain("timed out after 5s");
    expect(text).toContain("packages/runtime/src/a.ts");
    expect(text).toContain("packages/ts/src/references-c.ts");
    expect(text).toContain("KIBI_STAGED_MUTATION=0");
  });

  test("later lanes get what is left of the time cap", async () => {
    const h = harness({
      env: { KIBI_STAGED_MUTATION_TIMEOUT: "3" },
      staged: ["packages/runtime/src/a.ts", "packages/ts/src/references-c.ts"],
    });
    await stagedMutation(h.deps);
    expect(h.runs.map((r) => r.timeoutMs)).toEqual([3000, 1000]);
  });

  test("a spent budget times out without starting the next lane", async () => {
    const h = harness({
      env: { KIBI_STAGED_MUTATION_TIMEOUT: "1" },
      staged: ["packages/runtime/src/a.ts", "packages/ts/src/references-c.ts"],
    });
    expect(await stagedMutation(h.deps)).toBe(1);
    expect(h.runs).toHaveLength(1);
    expect(h.logs.join("\n")).toContain("timed out after 1s");
  });
});

describe("entry points", () => {
  test("main fails closed when the check throws", async () => {
    const logs: string[] = [];
    const code = await main(ROOT, {
      env: {},
      root: ROOT,
      git: () => {
        throw new Error("no git");
      },
      readSource: () => "",
      loadLanes: async () => [],
      mergeHeads: () => [],
      run: async () => ({ code: 0, timedOut: false, output: "" }),
      readReport: () => undefined,
      clean: () => {},
      removeSandbox: () => {},
      now: () => 0,
      log: (line) => logs.push(line),
    });
    expect(code).toBe(1);
    expect(logs[0]).toContain("failed to run");
    expect(logs[0]).toContain("no git");
  });

  test("main returns the check's own result", async () => {
    const code = await main(ROOT, {
      env: { KIBI_STAGED_MUTATION: "0" },
      root: ROOT,
      git: () => "",
      readSource: () => "",
      loadLanes: async () => [],
      mergeHeads: () => [],
      run: async () => ({ code: 0, timedOut: false, output: "" }),
      readReport: () => undefined,
      clean: () => {},
      removeSandbox: () => {},
      now: () => 0,
      log: () => {},
    });
    expect(code).toBe(0);
  });

  test("the real lanes follow the Stryker configs", async () => {
    const lanes = await loadLanes(ROOT);
    expect(lanes.map((lane) => lane.name)).toEqual([
      "main",
      "mcp",
      "editors",
      "treesitter",
    ]);
    const [main, mcp, editors, treesitter] = lanes as [Lane, Lane, Lane, Lane];

    expect(laneMutates(main, "packages/cli/src/cli-input.ts")).toBe(true);
    expect(laneMutates(main, "packages/swipl/index.js")).toBe(true);
    expect(laneMutates(main, "packages/runtime/src/index.ts")).toBe(false);
    expect(laneMutates(main, "packages/cli/src/diagnostics-other.ts")).toBe(
      false,
    );
    expect(main.modules["packages/cli/src/cli-input.ts"]?.runTests).toEqual([
      "packages/cli/tests/cli-input.test.ts",
    ]);
    expect(main.defaultTests).toContain(
      "packages/agent-core/tests/agent-core.test.ts",
    );
    expect(main.defaultTests).not.toContain(
      "packages/claude/tests/distribution.test.ts",
    );

    expect(laneMutates(mcp, "packages/mcp/src/server/tools.ts")).toBe(true);
    expect(laneMutates(mcp, "packages/mcp/src/types/x.d.ts")).toBe(false);
    expect(
      mcp.defaultTests.every((t) => t.startsWith("packages/mcp/tests/")),
    ).toBe(true);
    expect(laneMutates(editors, "packages/vscode/src/extension.ts")).toBe(true);
    expect(editors.defaultTests.length).toBeGreaterThan(0);

    const php =
      treesitter.modules["packages/plugin-treesitter/src/references-php.ts"];
    expect(php?.ownerTests).toEqual([
      "packages/plugin-treesitter/tests/mutation-php.test.ts",
    ]);
    expect(php?.runTests).toEqual(treesitter.defaultTests);
    expect(
      treesitter.modules[
        "packages/plugin-treesitter/src/preprocessor-idioms.ts"
      ]?.ownerTests,
    ).toEqual(["packages/plugin-treesitter/tests/preprocessor-idioms.test.ts"]);
    expect(
      treesitter.modules["packages/plugin-treesitter/src/reference-nodes.ts"]
        ?.ownerTests,
    ).toEqual([]);
  });

  test("realDeps reads git and reports from the repository", async () => {
    const deps = realDeps(ROOT);
    expect(deps.root).toBe(ROOT);
    expect(deps.git(["rev-parse", "--is-inside-work-tree"]).trim()).toBe(
      "true",
    );
    expect(() => deps.git(["no-such-subcommand"])).toThrow("failed");
    expect(deps.now()).toBeGreaterThan(0);
    expect(typeof deps.run).toBe("function");
    expect(deps.readSource("package.json")).toContain('"workspaces"');
    expect((await deps.loadLanes()).map((lane) => lane.name)).toContain("main");
  });

  test("realDeps reads the merge heads of a merge in progress", () => {
    const outside = mkdtempSync(join(tmpdir(), "staged-mutation-nogit-"));
    const repo = mkdtempSync(join(tmpdir(), "staged-mutation-merge-"));
    try {
      // Not a repository: no merge.
      expect(realDeps(outside).mergeHeads()).toEqual([]);
      const run = (...args: string[]) =>
        Bun.spawnSync(["git", ...args], { cwd: repo, env: {} });
      run("init", "-q");
      // A repository with no merge in progress.
      expect(realDeps(repo).mergeHeads()).toEqual([]);
      const head = "1".repeat(40);
      writeFileSync(join(repo, ".git", "MERGE_HEAD"), `${head}\n`);
      expect(realDeps(repo).mergeHeads()).toEqual([head]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
      rmSync(repo, { recursive: true, force: true });
    }
  });

  test("realDeps prepares and removes the sandbox and report", async () => {
    const dir = mkdtempSync(join(tmpdir(), "staged-mutation-root-"));
    try {
      const deps = realDeps(dir);
      expect(deps.readReport()).toBeUndefined();
      deps.clean(".stryker-tmp-staged-t");
      await Bun.write(join(dir, "reports/mutation/staged/mutation.json"), "{}");
      await Bun.write(join(dir, ".stryker-tmp-staged-t/x"), "1");
      expect(deps.readReport()).toBe("{}");
      deps.removeSandbox(".stryker-tmp-staged-t");
      expect(existsSync(join(dir, ".stryker-tmp-staged-t"))).toBe(false);
      deps.clean(".stryker-tmp-staged-t");
      expect(deps.readReport()).toBeUndefined();
      const lines: string[] = [];
      const spy = console.log;
      console.log = (line: string) => lines.push(line);
      try {
        deps.log("hello");
      } finally {
        console.log = spy;
      }
      expect(lines).toEqual(["hello"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
