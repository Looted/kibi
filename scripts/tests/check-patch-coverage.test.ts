import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addedLinesSinceMergeBase,
  findUncoveredAddedLines,
  formatUncovered,
  parseAddedLines,
  parseBaseArgument,
  parseLcovLineHits,
  runPatchCoverageCheck,
  runPatchCoverageIfMain,
} from "../check-patch-coverage";

const LCOV = [
  "TN:",
  "SF:packages/a/src/a.ts",
  "DA:1,3",
  "DA:2,0",
  "DA:3,0",
  "LF:3",
  "LH:1",
  "end_of_record",
  "TN:",
  "SF:packages/a/src/a.ts",
  "DA:3,2",
  "DA:4,0",
  "end_of_record",
  "stray",
  "DA:9,0",
  "",
].join("\n");

const DIFF = [
  "diff --git a/packages/a/src/a.ts b/packages/a/src/a.ts",
  "--- a/packages/a/src/a.ts",
  "+++ b/packages/a/src/a.ts",
  "@@ -1,0 +2,3 @@",
  "+x",
  "@@ -9 +9 @@",
  "+y",
  "@@ -5,2 +5,0 @@",
  "diff --git a/old.ts b/old.ts",
  "--- a/old.ts",
  "+++ /dev/null",
  "@@ -1 +0,0 @@",
  "diff --git a/other.ts b/other.ts",
  "+++ b/other.ts",
  "@@ -0,0 +1 @@",
  "",
].join("\n");

describe("parseLcovLineHits", () => {
  test("merges repeated records and ignores lines outside a record", () => {
    const hits = parseLcovLineHits(LCOV);
    expect([...(hits.get("packages/a/src/a.ts") ?? [])]).toEqual([
      [1, 3],
      [2, 0],
      [3, 2],
      [4, 0],
    ]);
    expect(hits.size).toBe(1);
  });
});

describe("parseAddedLines", () => {
  test("reads new-side hunk ranges and skips deletions and deleted files", () => {
    const added = parseAddedLines(DIFF);
    expect(added.get("packages/a/src/a.ts")).toEqual([2, 3, 4, 9]);
    expect(added.get("other.ts")).toEqual([1]);
    expect(added.has("old.ts")).toBe(false);
  });
});

describe("findUncoveredAddedLines", () => {
  test("reports only instrumented added lines with zero hits", () => {
    const uncovered = findUncoveredAddedLines(
      parseLcovLineHits(LCOV),
      new Map([
        ["packages/a/src/a.ts", [1, 2, 3, 4, 99]],
        ["packages/a/src/excluded.test.ts", [1]],
      ]),
    );
    expect(uncovered).toEqual([
      { file: "packages/a/src/a.ts", line: 2 },
      { file: "packages/a/src/a.ts", line: 4 },
    ]);
  });

  test("orders files by name", () => {
    const hits = new Map([
      ["b.ts", new Map([[1, 0]])],
      ["a.ts", new Map([[1, 0]])],
    ]);
    const uncovered = findUncoveredAddedLines(
      hits,
      new Map([
        ["b.ts", [1]],
        ["a.ts", [1]],
      ]),
    );
    expect(uncovered.map((entry) => entry.file)).toEqual(["a.ts", "b.ts"]);
  });
});

describe("formatUncovered", () => {
  test("groups lines per file", () => {
    expect(
      formatUncovered([
        { file: "a.ts", line: 1 },
        { file: "a.ts", line: 4 },
        { file: "b.ts", line: 2 },
      ]),
    ).toBe("  a.ts: 1, 4\n  b.ts: 2");
  });
});

describe("parseBaseArgument", () => {
  test("accepts --base=ref, --base ref, and defaults to origin/develop", () => {
    expect(parseBaseArgument(["--base=origin/x"])).toBe("origin/x");
    expect(parseBaseArgument(["--base", "main"])).toBe("main");
    expect(parseBaseArgument([])).toBe("origin/develop");
  });
});

describe("against a real git history", () => {
  const roots: string[] = [];
  const previousCwd = process.cwd();
  afterEach(() => {
    process.chdir(previousCwd);
    process.exitCode = 0;
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  function git(root: string, ...args: string[]): void {
    const result = spawnSync(
      "git",
      [
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root, encoding: "utf8" },
    );
    if (result.status !== 0) throw new Error(result.stderr);
  }

  function repo(): string {
    const root = mkdtempSync(join(tmpdir(), "kibi-patch-cov-"));
    roots.push(root);
    git(root, "init", "-q", "-b", "main");
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "a.ts"), "one\ntwo\n");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    git(root, "checkout", "-q", "-b", "feature");
    writeFileSync(join(root, "src", "a.ts"), "one\ntwo\nthree\nfour\n");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "change");
    return root;
  }

  test("diffs against the merge-base", () => {
    const root = repo();
    process.chdir(root);
    expect(addedLinesSinceMergeBase("main").get("src/a.ts")).toEqual([3, 4]);
  });

  test("fails on an uncovered added line and passes when covered", () => {
    const root = repo();
    process.chdir(root);
    const lcov = join(root, "lcov.info");
    const errors: string[] = [];
    const logs: string[] = [];
    const errorSpy = spyOn(console, "error").mockImplementation((m) => {
      errors.push(String(m));
    });
    const logSpy = spyOn(console, "log").mockImplementation((m) => {
      logs.push(String(m));
    });
    try {
      writeFileSync(
        lcov,
        "SF:src/a.ts\nDA:1,1\nDA:3,1\nDA:4,0\nend_of_record\n",
      );
      expect(runPatchCoverageCheck(["--base=main"], lcov)).toBe(1);
      expect(errors.join("\n")).toContain("src/a.ts: 4");
      writeFileSync(
        lcov,
        "SF:src/a.ts\nDA:1,1\nDA:3,1\nDA:4,5\nend_of_record\n",
      );
      expect(runPatchCoverageCheck(["--base=main"], lcov)).toBe(0);
      expect(logs.join("\n")).toContain("every added or changed");
    } finally {
      errorSpy.mockRestore();
      logSpy.mockRestore();
    }
  });

  test("reports git failures", () => {
    const root = repo();
    process.chdir(root);
    expect(() => addedLinesSinceMergeBase("no-such-ref")).toThrow(
      /git merge-base/,
    );
  });

  test("sets the exit code only when run as the entrypoint", () => {
    const root = repo();
    process.chdir(root);
    runPatchCoverageIfMain(false, []);
    expect(process.exitCode ?? 0).toBe(0);
    const errorSpy = spyOn(console, "error").mockImplementation(() => {});
    try {
      // No coverage/unit/lcov.info in the temporary repository.
      expect(() => runPatchCoverageIfMain(true, ["--base=main"])).toThrow();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
