import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  rollbackRefusal,
  undoWork,
  workCommits,
  workReverted,
} from "../src/assumption-rollback.js";
import { type Assumption, assumptionRollbackText } from "../src/assumptions.js";

const FILE = "src/client.ts";
const RECORD = ".kb/assumptions/REQ-a/client.json";

let root: string;
let behaviour: string;
let start: string;

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function commit(message: string, file = FILE, text = `${message}\n`): string {
  write(file, text);
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

const found = (recordedHead: string | undefined, tip?: string) =>
  workCommits(
    root,
    { rollback: [], recordedHead, sourceFile: FILE },
    RECORD,
    tip,
  ).found;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-rollback-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  commit("feat: client");
  behaviour = commit("fix: block redirects");
  start = commit("docs: unrelated", "README.md");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the rollback an agent sends", () => {
  test("may be left out, empty or name its own commits", () => {
    const work = commit("feat: follow redirects");
    for (const rollback of [undefined, [], [work], [work.toUpperCase()]])
      expect(rollbackRefusal(root, rollback, behaviour)).toBeUndefined();
  });

  test("is a list of commit ids", () => {
    for (const rollback of ["abc1234", [1], {}])
      expect(rollbackRefusal(root, rollback)).toBe(
        "rollback must be a list of commit ids",
      );
    for (const entry of [
      "HEAD",
      "revert by hand",
      "abc",
      `${start} x`,
      `x ${start}`,
    ])
      expect(rollbackRefusal(root, [entry])).toContain(
        `${JSON.stringify(entry)} is not a commit id`,
      );
    expect(rollbackRefusal(root, ["deadbeef"])).toContain(
      '"deadbeef" is not a commit in this repository',
    );
  });

  test("never names the commit behind the code or an older one", () => {
    const first = git("rev-parse", "--short", `${behaviour}^`);
    for (const entry of [behaviour, first]) {
      const refusal = rollbackRefusal(root, [entry], behaviour) as string;
      expect(refusal).toContain(
        `is ${behaviour}, the commit whose behaviour this record is about`,
      );
      expect(refusal).toContain("Send it again without rollback");
    }
    // Without a behaviour commit nothing marks them as older than the work.
    expect(rollbackRefusal(root, [behaviour])).toBeUndefined();
  });

  test("names commits of the current branch that the default branch lacks", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    expect(rollbackRefusal(root, [elsewhere])).toContain(
      "is not a commit of the current branch",
    );
    git("update-ref", "refs/remotes/origin/main", start);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    expect(rollbackRefusal(root, [start])).toContain(
      "is already on the default branch",
    );
    expect(rollbackRefusal(root, [commit("feat: mine")])).toBeUndefined();
  });
});

describe("the commits that carry an assumption's work", () => {
  test("are the named ones that can be reverted", () => {
    const work = commit("feat: follow");
    expect(
      workCommits(
        root,
        {
          rollback: [work, behaviour, "revert by hand", "deadbeef"],
          behaviourCommit: behaviour,
        },
        RECORD,
      ),
    ).toEqual({ named: [work], found: [] });
  });

  test("are found from HEAD as recorded, by the file they touch", () => {
    const first = commit("feat: follow");
    commit("docs: notes", "README.md", "notes\n");
    const second = commit("fix: follow twice");
    expect(found(start)).toEqual([second, first]);
    expect(found(undefined)).toEqual([]);
    expect(
      workCommits(root, { rollback: [], recordedHead: start }, RECORD).found,
    ).toEqual([]);
    // A rebased or unknown starting point says nothing.
    expect(found("deadbeef")).toEqual([]);
    expect(found(second, first)).toEqual([]);
    expect(found(start, first)).toEqual([first]);
  });

  test("end at the commit that committed the record", () => {
    const work = commit("feat: follow");
    commit("chore: record", RECORD, "{}\n");
    commit("feat: later, other work");
    expect(found(start)).toEqual([work]);
  });

  test("go past a record committed before any work", () => {
    commit("chore: record", RECORD, "{}\n");
    const work = commit("feat: follow");
    expect(found(start)).toEqual([work]);
  });

  test("need a starting point the branch still holds", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    commit("feat: follow");
    expect(found(elsewhere)).toEqual([]);
  });

  test("stand when the record file cannot be asked about", () => {
    const work = commit("feat: follow");
    expect(
      workCommits(
        root,
        { rollback: [], recordedHead: start, sourceFile: FILE },
        "../outside.json",
      ).found,
    ).toEqual([work]);
  });

  test("keep a commit that only speaks of a revert", () => {
    const work = commit(
      "fix: x\n\nThis reverts commit abc, in part",
      FILE,
      "x\n",
    );
    expect(found(start)).toEqual([work]);
  });

  test("leave out reverts, merges and the default branch", () => {
    const work = commit("feat: follow");
    git("revert", "--no-edit", work);
    expect(found(start)).toEqual([work]);
    git("update-ref", "refs/remotes/origin/main", work);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    expect(found(start)).toEqual([]);
    const later = commit("feat: after the branch");
    expect(found(start)).toEqual([later]);
  });

  test("leave out a merge commit", () => {
    git("checkout", "-q", "-b", "side");
    const side = commit("feat: side");
    git("checkout", "-q", "main");
    commit("docs: meanwhile", "README.md", "meanwhile\n");
    git("merge", "-q", "--no-ff", "--no-edit", "side");
    expect(found(start)).toEqual([side]);
  });

  test("are reverted when every one of them is", () => {
    const first = commit("feat: follow");
    const second = commit("feat: again");
    const work = { named: [] as string[], found: [second, first] };
    expect(workReverted(root, work, ["HEAD"])).toBe(false);
    git("revert", "--no-edit", second);
    expect(workReverted(root, work, ["HEAD"])).toBe(false);
    expect(
      workReverted(root, { named: [second], found: [first] }, ["HEAD"]),
    ).toBe(true);
    git("revert", "--no-edit", first);
    expect(workReverted(root, work, ["HEAD"])).toBe(true);
    expect(workReverted(root, { named: [], found: [] }, ["HEAD"])).toBe(false);
    expect(
      workReverted(root, { named: ["deadbeef"], found: [] }, ["HEAD"]),
    ).toBe(false);
    expect(workReverted(root, work, ["no-such-ref"])).toBe(false);
  });
});

describe("how the work is undone", () => {
  const restore = (file: string, word = file) =>
    `discard the uncommitted changes to ${file} with git restore --source=HEAD --staged --worktree -- ${word} (it drops every uncommitted change to that file)`;

  test("nothing, before the file changed", () => {
    expect(undoWork(root, FILE, [])).toBe(
      `nothing to undo: ${FILE} has no change`,
    );
  });

  test("restores an uncommitted change, staged or not", () => {
    write(FILE, "follow\n");
    expect(undoWork(root, FILE, [])).toBe(restore(FILE));
    git("add", "-A");
    expect(undoWork(root, FILE, [])).toBe(restore(FILE));
    execFileSync(
      "git",
      ["restore", "--source=HEAD", "--staged", "--worktree", "--", FILE],
      { cwd: root },
    );
    expect(git("status", "--porcelain")).toBe("");
  });

  test("quotes a path a shell would split", () => {
    const file = "src/a client's.ts";
    commit("feat: odd name", file);
    write(file, "changed\n");
    expect(undoWork(root, file, [])).toBe(
      restore(file, "'src/a client'\\''s.ts'"),
    );
  });

  test("deletes a file no commit holds", () => {
    write("src/new.ts", "x\n");
    expect(undoWork(root, "src/new.ts", [])).toBe(
      "delete src/new.ts, which no commit holds yet",
    );
    git("add", "-A");
    unlinkSync(path.join(root, "src/new.ts"));
    expect(undoWork(root, "src/new.ts", [])).toBe(
      "nothing to undo: src/new.ts has no change",
    );
  });

  test("reverts its commits newest first, after what is uncommitted", () => {
    const first = commit("feat: follow");
    const second = commit("feat: again");
    expect(undoWork(root, FILE, [first, second])).toBe(
      `git revert ${second} ${first}`,
    );
    write(FILE, "more\n");
    expect(undoWork(root, FILE, [first])).toBe(
      `${restore(FILE)}, then git revert ${first}`,
    );
    expect(undoWork(root, undefined, [first])).toBe(`git revert ${first}`);
  });

  test("is what a record read with its undo says", () => {
    const record = { rollback: ["abc1234"], undo: "drop it" };
    expect(assumptionRollbackText(record as unknown as Assumption)).toBe(
      "drop it",
    );
    for (const [rollback, text] of [
      [[], "undo the uncommitted edit"],
      [["abc1234", "def5678"], "git revert abc1234 def5678"],
    ] as const)
      expect(
        assumptionRollbackText({ rollback } as unknown as Assumption),
      ).toBe(text);
  });

  test("says what it can without a file or a repository", () => {
    expect(undoWork(root, undefined, [])).toBe("undo the uncommitted edit");
    const outside = mkdtempSync(path.join(tmpdir(), "kibi-no-git-"));
    try {
      expect(undoWork(outside, FILE, [])).toBe("undo the uncommitted edit");
      expect(undoWork(outside, FILE, ["abc1234"])).toBe("git revert abc1234");
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});
