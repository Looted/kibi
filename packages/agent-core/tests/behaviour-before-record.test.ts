import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  behaviourBeforeRecord,
  contradictedCodeNote,
  contradictionOrigin,
} from "../src/code-drift.js";

/**
 * Which commit a contradiction names: the lines are given as HEAD has them and
 * read as the commit that recorded the requirement had them.
 */

const ID = "REQ-inline";
const FILE = "src/serve.ts";
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const base = (count: number) =>
  Array.from(
    { length: count },
    (_, index) => `const v${index + 1} = ${index + 1}00;`,
  );
const BASE = base(6);

/**
 * A six-line file whose lines were each last written by their own commit, in
 * the given order, and then the requirement. The newest commit among the
 * lines of a span tells which lines were read: the last line's in ascending
 * order, the first line's in descending order.
 */
function history(
  order: "ascending" | "descending",
  recordRule = true,
  count = 6,
) {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-behaviour-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
  const write = (file: string, lines: readonly string[]) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), `${lines.join("\n")}\n`);
  };
  const commit = (message: string) => {
    git("add", "-A");
    git("commit", "-q", "--allow-empty", "-m", message);
    return git("rev-parse", "--short", "HEAD");
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  const rows = base(count);
  const lines = rows.map((_, index) => `placeholder ${index}`);
  write(FILE, lines);
  commit("start");
  const made: string[] = [];
  const indexes = rows.map((_, index) => index);
  if (order === "descending") indexes.reverse();
  for (const index of indexes) {
    lines[index] = rows[index] as string;
    write(FILE, lines);
    made[index] = commit(`line ${index + 1}`);
  }
  if (recordRule) {
    write(`.kb/requirements/${ID}.md`, [
      "---",
      `id: ${ID}`,
      "type: req",
      "status: open",
      "semantic_text: A document is served inline.",
      "---",
      "",
      "A document is served inline.",
    ]);
    commit("record the rule");
  }
  const of = (line: number) => `${made[line - 1]}`;
  return { root, write, commit, of };
}

/** The line of BASE whose commit is named for `span` after `head` is committed. */
function named(
  head: readonly string[],
  span: readonly [number, number],
): [number | undefined, number | undefined] {
  return (["descending", "ascending"] as const).map((order) => {
    const { root, write, commit, of } = history(order);
    write(FILE, head);
    commit("the agent's edit");
    const origin = behaviourBeforeRecord(root, {
      requirementId: ID,
      sourceFile: FILE,
      startLine: span[0],
      endLine: span[1],
    });
    return [1, 2, 3, 4, 5, 6].find((line) => of(line) === origin?.commit);
  }) as [number | undefined, number | undefined];
}

const [L1, L2, L3, L4, L5, L6] = BASE as [
  string,
  string,
  string,
  string,
  string,
  string,
];

describe("lines of HEAD read as the record's commit had them", () => {
  test("shift past lines added above them", () => {
    const head = ["a", "b", L1, L2, L3, L4, L5, L6];
    expect(named(head, [4, 5])).toEqual([2, 3]);
    expect(named(head, [3, 3])).toEqual([1, 1]);
  }, 120_000);

  test("shift past lines removed above them, not below", () => {
    expect(named([L1, L3, L4, L5, L6], [2, 3])).toEqual([3, 4]);
    expect(named([L1, L2, L4, L5, L6], [1, 2])).toEqual([1, 2]);
  }, 120_000);

  test("cover what a rewrite replaced", () => {
    const head = [L1, L2, "x", "y", "z", L5, L6];
    expect(named(head, [4, 4])).toEqual([3, 4]);
    expect(named(head, [3, 5])).toEqual([3, 4]);
    expect(named(head, [6, 7])).toEqual([5, 6]);
  }, 120_000);

  test("leave out lines that were not there yet", () => {
    const head = [L1, L2, "x", "y", L3, L4, L5, L6];
    expect(named(head, [3, 4])).toEqual([undefined, undefined]);
    expect(named(head, [2, 3])).toEqual([2, 2]);
    expect(named(head, [4, 5])).toEqual([3, 3]);
  }, 120_000);

  test("are the whole file when the lines are unknown", () => {
    expect(named([...BASE, "a"], [0, 0])).toEqual([1, 6]);
  }, 120_000);
});

describe("the commit a contradiction names", () => {
  const code = {
    requirementId: ID,
    sourceFile: FILE,
    startLine: 2,
    endLine: 2,
  };

  test("is the one it carries, else found, and the last one for new code", () => {
    const { root, write, commit, of } = history("ascending");
    expect(
      contradictionOrigin(root, { ...code, behaviourCommit: "abc1234" }),
    ).toEqual({ commit: "abc1234", subject: "" });
    expect(contradictionOrigin(root, code)).toMatchObject({
      commit: of(2),
      subject: "line 2",
    });
    write("src/new.ts", ["const later = 1;"]);
    const added = { ...code, sourceFile: "src/new.ts", startLine: 1 };
    // In no commit yet, so there is none to name.
    expect(
      behaviourBeforeRecord(root, { ...added, endLine: 1 }),
    ).toBeUndefined();
    expect(contradictedCodeNote(root, { ...added, endLine: 1 })).toBe("");
    const wrote = commit("add a file after the rule");
    expect(behaviourBeforeRecord(root, { ...added, endLine: 1 })).toMatchObject(
      { commit: wrote },
    );
  }, 120_000);

  test("is called current until a later commit changes those lines", () => {
    const { root, write, commit, of } = history("ascending");
    const note = () => contradictedCodeNote(root, code);
    write(FILE, [L1, L2, L3, L4, L5, "const v6 = 601;"]);
    commit("change another line");
    expect(note()).toBe(` (current behaviour from ${of(2)} "line 2")`);
    write(FILE, [L1, "const v2 = 201;", L3, L4, L5, L6]);
    commit("the agent's edit");
    expect(note()).toBe(` (contradicted behaviour from ${of(2)} "line 2")`);
  }, 120_000);

  test("follows lines through one-line and many-line changes", () => {
    const count = 30;
    const { root, write, commit, of } = history("ascending", true, count);
    const rows = base(count);
    const at = (head: readonly string[], line: number) => {
      write(FILE, head);
      commit("edit");
      const origin = behaviourBeforeRecord(root, {
        ...code,
        startLine: line,
        endLine: line,
      });
      return Array.from({ length: count }, (_, index) => index + 1).find(
        (each) => of(each) === origin?.commit,
      );
    };
    const added = [
      "@@ -1,5 +1,9 @@",
      ...Array.from({ length: 11 }, (_, index) => `new ${index}`),
    ];
    // Twelve lines added above, and one line rewritten further down.
    const rewritten = rows.map((row, index) =>
      index === 19 ? "changed" : row,
    );
    expect(at([...added, ...rewritten], 32)).toBe(20);
    expect(at([...added, ...rewritten], 33)).toBe(21);
    expect(at([...added, ...rewritten], 42)).toBe(30);
    // One line removed, then eleven.
    expect(at([...rows.slice(0, 14), ...rows.slice(15)], 20)).toBe(21);
    expect(at([...rows.slice(0, 2), ...rows.slice(13)], 10)).toBe(21);
    // One line added.
    expect(at([...rows.slice(0, 12), "one", ...rows.slice(12)], 22)).toBe(21);
  }, 240_000);

  test("keeps a carried commit's own reading of current", () => {
    const { root, write, commit, of } = history("ascending");
    const carried = { ...code, behaviourCommit: of(6) };
    const note = () => contradictedCodeNote(root, carried);
    expect(note()).toBe(` (current behaviour from ${of(6)} "")`);
    write(FILE, [L1, L2, L3, L4, L5, "const v6 = 601;"]);
    commit("change another line");
    expect(note()).toBe(` (contradicted behaviour from ${of(6)} "")`);
  }, 120_000);

  test("still names the commit when the file is gone", () => {
    const { root, commit, of } = history("ascending");
    rmSync(path.join(root, FILE));
    commit("remove the file");
    expect(contradictedCodeNote(root, code)).toContain(
      "(contradicted behaviour from ",
    );
    expect(of(2)).toBeDefined();
  }, 120_000);

  test("is a later one on the default branch, never this branch's own", () => {
    const { root, write, commit, of } = history("ascending");
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
    const publish = () => {
      git("update-ref", "refs/remotes/origin/main", "HEAD");
      git(
        "symbolic-ref",
        "refs/remotes/origin/HEAD",
        "refs/remotes/origin/main",
      );
    };
    const named = () => behaviourBeforeRecord(root, code)?.commit;
    publish();
    // Nothing on the default branch changed the line since the record.
    write(FILE, [L1, L2, L3, L4, L5, "const v6 = 601;"]);
    const elsewhere = commit("change another line");
    publish();
    expect(named()).toBe(of(2));
    write(FILE, [L1, "const v2 = 201;", L3, L4, L5, "const v6 = 601;"]);
    commit("the branch's own edit");
    expect(named()).toBe(of(2));
    publish();
    const theirs = git("rev-parse", "--short", "HEAD").trim();
    expect(named()).toBe(theirs);
    expect(theirs).not.toBe(elsewhere);
    // Their commit stays the one named under the branch's own on top.
    write(FILE, [L1, "const v2 = 202;", L3, L4, L5, "const v6 = 601;"]);
    commit("the branch's next edit");
    expect(named()).toBe(theirs);
    expect(contradictedCodeNote(root, code)).toBe(
      ` (contradicted behaviour from ${theirs} "the branch's own edit")`,
    );
  }, 120_000);

  test("is the one before the record when the default branch cannot say", () => {
    const { root, write, commit, of } = history("ascending");
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
    const track = (commitId: string) => {
      git("update-ref", "refs/remotes/origin/main", commitId);
      git(
        "symbolic-ref",
        "refs/remotes/origin/HEAD",
        "refs/remotes/origin/main",
      );
    };
    // A default branch that shares no history with this one.
    track(git("commit-tree", "-m", "apart", "HEAD^{tree}"));
    write(FILE, [L1, "const v2 = 201;", L3, L4, L5, L6]);
    commit("the branch's own edit");
    expect(behaviourBeforeRecord(root, code)?.commit).toBe(of(2));
    // Code the default branch does not have, with its lines known or not.
    write("src/new.ts", ["const later = 1;"]);
    const wrote = commit("add a file after the rule");
    track(git("rev-parse", "HEAD~1"));
    for (const startLine of [0, 1])
      expect(
        behaviourBeforeRecord(root, {
          ...code,
          sourceFile: "src/new.ts",
          startLine,
          endLine: startLine,
        })?.commit,
      ).toBe(wrote);
  }, 120_000);

  test("follows code renamed since the record", () => {
    const { root, write, commit, of } = history("ascending", false);
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
    // A second file that is renamed too, listed before the one asked about.
    write("src/other.ts", ["const other = 1;", "const more = 2;"]);
    commit("add another file");
    write(`.kb/requirements/${ID}.md`, [
      "---",
      `id: ${ID}`,
      "type: req",
      "status: open",
      "semantic_text: A document is served inline.",
      "---",
      "",
      "A document is served inline.",
    ]);
    commit("record the rule");
    git("mv", "src/other.ts", "src/elsewhere.ts");
    git("mv", FILE, "src/moved.ts");
    commit("move the files");
    // The branch then rewrites the line, so only the old name says who had it.
    write("src/moved.ts", [L1, "const v2 = 201;", L3, L4, L5, L6]);
    commit("the branch's own edit");
    expect(
      behaviourBeforeRecord(root, { ...code, sourceFile: "src/moved.ts" })
        ?.commit,
    ).toBe(of(2));
  }, 120_000);

  test("counts the branch's commits made before the record", () => {
    const { root, write, commit } = history("ascending", false);
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    write(FILE, [L1, "const v2 = 201;", L3, L4, L5, L6]);
    const before = commit("change it before the rule");
    write(`.kb/requirements/${ID}.md`, [
      "---",
      `id: ${ID}`,
      "type: req",
      "status: open",
      "semantic_text: A document is served inline.",
      "---",
      "",
      "A document is served inline.",
    ]);
    commit("record the rule");
    expect(behaviourBeforeRecord(root, code)?.commit).toBe(before);
  }, 120_000);

  test("is the code's last one while no record is committed", () => {
    const { root, of } = history("ascending", false);
    expect(behaviourBeforeRecord(root, code)).toMatchObject({ commit: of(2) });
  }, 120_000);
});
