import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  copyReversed,
  recordedCommits,
  rollbackRefusal,
  undoWork,
  workCommits,
  workReverted,
} from "../src/assumption-rollback.js";
import {
  type Assumption,
  assumptionFileHash,
  assumptionReversed,
  assumptionRollbackText,
  parseAssumption,
  withRollback,
} from "../src/assumptions.js";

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

/**
 * A commit to the same file that another checkout made, on the local branch
 * `develop`: this checkout only fetched it.
 */
function teammate(text = "theirs\n"): string {
  const clone = mkdtempSync(path.join(tmpdir(), "kibi-teammate-"));
  try {
    const there = (...args: string[]) =>
      execFileSync("git", ["-C", clone, ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    execFileSync("git", ["clone", "-q", root, clone]);
    there("config", "user.email", "mate@example.com");
    there("config", "user.name", "Mate");
    writeFileSync(path.join(clone, FILE), text);
    there("add", "-A");
    there("commit", "-q", "-m", "feat: a teammate's change");
    git("fetch", "-q", clone, "+HEAD:refs/heads/develop");
    return there("rev-parse", "--short", "HEAD");
  } finally {
    rmSync(clone, { recursive: true, force: true });
  }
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
    const head = git("rev-parse", "HEAD");
    const work = commit("feat: follow redirects");
    for (const rollback of [undefined, [], [work], [work.toUpperCase()]])
      expect(rollbackRefusal(root, rollback, behaviour, head)).toBeUndefined();
  });

  test("never names what the branch held before the assumption", () => {
    const work = commit("feat: follow redirects");
    for (const entry of [work, start])
      expect(rollbackRefusal(root, [entry])).toContain(
        "was already on the branch before the assumption was recorded",
      );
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
  });

  test("reads a commit behind the code only from an id", () => {
    const head = git("rev-parse", "HEAD");
    const work = commit("feat: follow redirects");
    expect(rollbackRefusal(root, [work], "HEAD", head)).toBeUndefined();
  });

  test("names commits of the current branch that the default branch lacks", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    expect(rollbackRefusal(root, [elsewhere], undefined, start)).toContain(
      "is not a commit of the current branch",
    );
    const mine = commit("feat: mine");
    git("update-ref", "refs/remotes/origin/main", mine);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    expect(rollbackRefusal(root, [mine], undefined, start)).toContain(
      "is already on the default branch",
    );
    expect(
      rollbackRefusal(root, [commit("feat: more")], undefined, start),
    ).toBeUndefined();
  });

  test("never names a merge or a teammate's commit that was merged in", () => {
    const theirs = teammate();
    commit("docs: meanwhile", "README.md", "meanwhile\n");
    git("merge", "-q", "--no-ff", "--no-edit", "develop");
    const merge = git("rev-parse", "--short", "HEAD");
    expect(rollbackRefusal(root, [merge], undefined, start)).toContain(
      "is a merge commit",
    );
    expect(rollbackRefusal(root, [theirs], undefined, start)).toContain(
      "was not made in this checkout",
    );
  });

  test("never names a teammate's commit that was fast-forwarded in", () => {
    const theirs = teammate();
    // A branch whose name reads like a commit in the reflog's words.
    git("branch", "-m", "develop", "their-commit");
    git("merge", "-q", "--ff-only", "their-commit");
    expect(rollbackRefusal(root, [theirs], undefined, start)).toContain(
      "was not made in this checkout",
    );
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
    ).toEqual({ named: [], found: [], unclear: true });
    expect(
      workCommits(
        root,
        {
          rollback: [work, start, behaviour, "revert by hand"],
          behaviourCommit: behaviour,
          recordedHead: start,
        },
        RECORD,
      ),
    ).toEqual({ named: [work], found: [], unclear: false });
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

  const mineAndTheirs = () => {
    const theirs = teammate("fix: block redirects\ntheirs\n");
    write("src/mine.ts", "x\n");
    git("add", "-A");
    git("commit", "-q", "-m", "chore: aside");
    return theirs;
  };

  for (const [name, remote] of [
    ["no origin/HEAD", false],
    ["origin/HEAD on main while develop was merged", true],
  ] as const)
    test(`are only this line's own with ${name}`, () => {
      if (remote) {
        git("update-ref", "refs/remotes/origin/main", start);
        git(
          "symbolic-ref",
          "refs/remotes/origin/HEAD",
          "refs/remotes/origin/main",
        );
      }
      const theirs = mineAndTheirs();
      const mine = commit("feat: follow", FILE, "fix: block redirects\nmine\n");
      expect(() =>
        git("merge", "--no-edit", "-X", "ours", "develop"),
      ).not.toThrow();
      expect(found(start)).toEqual([mine]);
      expect(undoWork(root, FILE, found(start))).toBe(`git revert ${mine}`);
      expect(found(start)).not.toContain(theirs);
    });

  test("are never a teammate's commit that was fast-forwarded in", () => {
    const theirs = teammate();
    git("merge", "-q", "--ff-only", "develop");
    const only = workCommits(
      root,
      { rollback: [theirs], recordedHead: start, sourceFile: FILE },
      RECORD,
    );
    expect(only).toEqual({ named: [], found: [], unclear: true });
    expect(undoWork(root, FILE, [], only.unclear)).toBe(
      "Kibi cannot tell which commits are the work, so it names none",
    );
    const mine = commit("feat: follow");
    expect(found(start)).toEqual([mine]);
  });

  test("are never a teammate's commit that changes no line", () => {
    git("checkout", "-q", "-b", "develop");
    const theirs = commit("feat: empty", "empty.txt", "");
    git("checkout", "-q", "main");
    git("reflog", "expire", "--expire=now", "--all");
    git("merge", "-q", "--ff-only", "develop");
    expect(
      workCommits(
        root,
        { rollback: [theirs], recordedHead: start, sourceFile: "empty.txt" },
        RECORD,
      ),
    ).toEqual({ named: [], found: [], unclear: true });
  });

  test("survive history simplification of a merged side", () => {
    // The merge ends with the other side's text, so the default log follows
    // that side alone and drops the commits of this line.
    teammate("same\n");
    const mine = commit("feat: follow", FILE, "fix: block redirects\nmine\n");
    const back = commit("feat: as they have it", FILE, "same\n");
    git("merge", "-q", "--no-ff", "--no-edit", "develop");
    // `back` writes the file as the other branch has it, so it is not named.
    expect(found(start)).toEqual([mine]);
    expect(found(start)).not.toContain(back);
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

  test("take a starting point from nothing but an id", () => {
    commit("feat: follow");
    expect(found("main~1")).toEqual([]);
  });

  test("names none from a starting point the line does not hold", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    const work = commit("feat: follow");
    expect(
      workCommits(
        root,
        { rollback: [work], recordedHead: elsewhere, sourceFile: FILE },
        RECORD,
      ),
    ).toEqual({ named: [], found: [], unclear: true });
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
    const later = commit(
      "feat: after the branch",
      FILE,
      "fix: block redirects\nlater\n",
    );
    expect(found(start)).toEqual([later]);
  });

  test("leave out a merge commit", () => {
    git("checkout", "-q", "-b", "side");
    const side = commit("feat: side");
    git("checkout", "-q", "main");
    commit("docs: meanwhile", "README.md", "meanwhile\n");
    git("merge", "-q", "--no-ff", "--no-edit", "side");
    // Only the merged side holds it, so the line cannot be said to have made it.
    expect(found(start)).not.toContain(side);
    expect(found(start)).toEqual([]);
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

describe("the commits that have to be reverted", () => {
  test("are every one that may carry the work, however it got here", () => {
    const theirs = teammate();
    git("merge", "-q", "--ff-only", "develop");
    const work = {
      rollback: [theirs, behaviour, "HEAD"],
      behaviourCommit: behaviour,
      recordedHead: start,
      sourceFile: FILE,
    };
    expect(recordedCommits(root, work, RECORD)).toEqual({
      named: [theirs],
      found: [theirs],
    });
    git("revert", "--no-edit", theirs);
    expect(recordedCommits(root, work, RECORD).found).toEqual([theirs]);
  });

  test("are none of what the default branch already holds", () => {
    const merged = commit("feat: follow");
    git("update-ref", "refs/remotes/origin/main", merged);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    const later = commit("feat: follow twice");
    expect(
      recordedCommits(
        root,
        { rollback: [], recordedHead: start, sourceFile: FILE },
        RECORD,
      ).found,
    ).toEqual([later]);
  });

  test("are none without a start the branch holds, or a file", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    commit("feat: follow");
    for (const [recordedHead, sourceFile] of [
      [undefined, FILE],
      [elsewhere, FILE],
      [start, undefined],
      [git("rev-parse", "HEAD"), FILE],
    ])
      expect(
        recordedCommits(
          root,
          { rollback: [], recordedHead, sourceFile },
          RECORD,
        ),
      ).toStrictEqual({ named: [], found: [] });
  });

  test("count an amended commit as made here", () => {
    commit("feat: follow");
    git("commit", "-q", "--amend", "-m", "feat: follow redirects");
    expect(found(start)).toEqual([git("rev-parse", "--short", "HEAD")]);
  });

  test("are never named by anything but a commit id", () => {
    const work = commit("feat: follow");
    expect(
      workCommits(
        root,
        { rollback: ["HEAD", work], recordedHead: start },
        RECORD,
      ).named,
    ).toEqual([work]);
  });

  test("cannot be told only when something may carry the work", () => {
    git("checkout", "-q", "-b", "other");
    const elsewhere = commit("feat: elsewhere", "src/other.ts");
    git("checkout", "-q", "main");
    for (const [rollback, recordedHead, unclear] of [
      [[], start, false],
      [[], undefined, false],
      [[], elsewhere, true],
      [["abc1234"], start, true],
    ] as const)
      expect(
        workCommits(root, { rollback, recordedHead }, RECORD).unclear,
      ).toBe(unclear);
  });

  test("are told when one is found, and not when another's touches", () => {
    const rolled = { rollback: [], recordedHead: start, sourceFile: FILE };
    teammate();
    git("merge", "-q", "--ff-only", "develop");
    expect(workCommits(root, rolled, RECORD).unclear).toBe(true);
    const mine = commit("feat: follow");
    expect(workCommits(root, rolled, RECORD)).toEqual({
      named: [],
      found: [mine],
      unclear: false,
    });
  });

  test("leave a record no commit holds with nothing to tell", () => {
    const record = {
      rollback: [],
      requirementId: "REQ-a",
      kind: "level",
      sourceFile: FILE,
    } as unknown as Assumption;
    expect(withRollback(root, record).undo).toBe(
      `nothing to undo since the assumption was recorded: ${FILE} has no change`,
    );
    const outside = mkdtempSync(path.join(tmpdir(), "kibi-no-git-"));
    try {
      expect(withRollback(outside, record).undo).toBe(
        "undo the uncommitted edit",
      );
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe("how the work is undone", () => {
  const restore = (file: string, word = file) =>
    `discard the uncommitted changes to ${file} with git restore --source=HEAD --staged --worktree -- ${word} (it drops every uncommitted change to that file)`;

  test("nothing, before the file changed", () => {
    expect(undoWork(root, FILE, [])).toBe(
      `nothing to undo since the assumption was recorded: ${FILE} has no change`,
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

  const run = (command: string) =>
    execFileSync(
      "sh",
      ["-c", /git [^(]*(?= \()|git rm .*$/.exec(command)?.[0] as string],
      {
        cwd: root,
      },
    );

  test("deletes a file no commit holds, staged or not", () => {
    write("src/new.ts", "x\n");
    expect(undoWork(root, "src/new.ts", [])).toBe(
      "delete src/new.ts, which no commit holds yet",
    );
    const staged =
      "remove src/new.ts, which no commit holds yet, with git rm -f -- src/new.ts";
    git("add", "-A");
    expect(undoWork(root, "src/new.ts", [])).toBe(staged);
    unlinkSync(path.join(root, "src/new.ts"));
    // Still staged, so there is still something to undo.
    expect(undoWork(root, "src/new.ts", [])).toBe(staged);
    run(staged);
    expect(git("status", "--porcelain")).toBe("");
  });

  test("restores both names of a staged rename", () => {
    git("mv", FILE, "src/moved.ts");
    for (const file of [FILE, "src/moved.ts"])
      expect(undoWork(root, file, [])).toBe(
        `undo the staged rename of ${FILE} to src/moved.ts with git restore --source=HEAD --staged --worktree -- ${FILE} src/moved.ts (it drops every uncommitted change to those files)`,
      );
    run(undoWork(root, "src/moved.ts", []));
    expect(git("status", "--porcelain")).toBe("");
  });

  test("finds the rename of its own file among others", () => {
    git("mv", FILE, "src/moved.ts");
    git("mv", "README.md", "NOTES.md");
    for (const [file, from] of [
      ["src/moved.ts", `${FILE} to src/moved.ts`],
      ["NOTES.md", "README.md to NOTES.md"],
    ] as const)
      expect(undoWork(root, file, [])).toContain(
        `undo the staged rename of ${from} with`,
      );
    write("src/new.ts", "x\n");
    expect(undoWork(root, "src/new.ts", [])).toBe(
      "delete src/new.ts, which no commit holds yet",
    );
  });

  test("says both what to drop and that the commits cannot be told", () => {
    const untold =
      "Kibi cannot tell which commits are the work, so it names none";
    expect(undoWork(root, FILE, [], true)).toBe(untold);
    write(FILE, "follow\n");
    expect(undoWork(root, FILE, [], true)).toBe(`${restore(FILE)}; ${untold}`);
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
      [
        ["abc1234", "def5678"],
        "Kibi cannot tell which commits are the work, so it names none",
      ],
    ] as const)
      expect(
        assumptionRollbackText({ rollback } as unknown as Assumption),
      ).toBe(text);
    // An unapproved requirement's commits are Kibi's own reading.
    expect(
      assumptionRollbackText({
        kind: "unapproved_requirement",
        rollback: ["abc1234", "def5678"],
      } as unknown as Assumption),
    ).toBe("git revert abc1234 def5678");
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

describe("an id a committed record carries", () => {
  const record = (fields: Record<string, unknown>) =>
    parseAssumption(
      JSON.stringify({
        version: 1,
        kind: "code_contradiction",
        requirementId: "REQ-a",
        statementHash: "sha256:x",
        question: "which?",
        recommendation: "keep",
        rollback: [],
        recordedAt: "2026-01-01T00:00:00.000Z",
        sourceFile: FILE,
        symbol: "send",
        side: "keep_code",
        ...fields,
      }),
    ) as Assumption;

  test("is dropped unless it is an id, and the record stays", () => {
    for (const bad of ["--output=x", "HEAD", "abc", 7])
      for (const key of ["recordedHead", "snapshotBlob"]) {
        const read = record({ [key]: bad });
        expect(read.question).toBe("which?");
        expect(key in read).toBe(false);
      }
    expect("behaviourCommit" in record({ behaviourCommit: "--all" })).toBe(
      false,
    );
    for (const id of [start, "a".repeat(40), "b".repeat(64)])
      expect(
        record({ recordedHead: id, behaviourCommit: id, snapshotBlob: id }),
      ).toMatchObject({
        recordedHead: id,
        behaviourCommit: id,
        snapshotBlob: id,
      });
  });

  test("is never read by Git as an option, so nothing is written", () => {
    const out = mkdtempSync(path.join(tmpdir(), "kibi-injected-"));
    try {
      commit("feat: follow");
      const bad = `--output=${out}/x`;
      const work = {
        rollback: [bad],
        recordedHead: bad,
        behaviourCommit: bad,
        snapshotBlob: bad,
        sourceFile: FILE,
      };
      write(FILE, "more\n");
      workCommits(root, work, RECORD);
      recordedCommits(root, work, RECORD);
      workCommits(root, work, RECORD, bad);
      expect(rollbackRefusal(root, [start], bad, bad)).toBeDefined();
      undoWork(root, FILE, [], false, bad);
      workReverted(root, { named: [bad], found: [] }, [bad]);
      withRollback(root, {
        ...work,
        kind: "level",
      } as unknown as Assumption);
      expect(readdirSync(out)).toEqual([]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe("a change another branch already has", () => {
  const rolled = () => ({
    rollback: [] as string[],
    recordedHead: start,
    sourceFile: FILE,
  });
  const borrowedWords = "a change another branch already has";
  const defaultBranch = (at: string) => {
    git("update-ref", "refs/remotes/origin/main", at);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  };
  /** A teammate's commit on the remote-tracking branch `origin/mate`. */
  const mate = (text = "theirs\n") => {
    const theirs = teammate(text);
    git("update-ref", "refs/remotes/origin/mate", "develop");
    git("branch", "-q", "-D", "develop");
    return theirs;
  };
  const refused = (mine: string) => {
    expect(workCommits(root, rolled(), RECORD)).toEqual({
      named: [],
      found: [],
      unclear: true,
    });
    expect(
      workCommits(root, { ...rolled(), rollback: [mine] }, RECORD).named,
    ).toEqual([]);
    expect(rollbackRefusal(root, [mine], undefined, start)).toContain(
      "Kibi cannot tell",
    );
  };

  test("is not this work's when it was cherry-picked", () => {
    const theirs = mate();
    defaultBranch("refs/remotes/origin/mate");
    commit("docs: meanwhile", "README.md", "meanwhile\n");
    const before = git("rev-parse", "HEAD");
    git("cherry-pick", theirs);
    const picked = git("rev-parse", "--short", "HEAD");
    expect(found(before)).toEqual([]);
    expect(rollbackRefusal(root, [picked], undefined, before)).toContain(
      "was not made in this checkout",
    );
    // Rewording it is a commit made here, with the same patch.
    git("commit", "-q", "--amend", "-m", "fix: mine now");
    const amended = git("rev-parse", "--short", "HEAD");
    expect(found(before)).toEqual([]);
    expect(rollbackRefusal(root, [amended], undefined, before)).toContain(
      borrowedWords,
    );
    // Merging its source afterwards changes nothing about whose it was.
    git("merge", "-q", "--no-ff", "--no-edit", "origin/mate");
    expect(found(before)).toEqual([]);
  });

  test("is not this work's when a conflicted cherry-pick was finished", () => {
    const theirs = mate();
    commit("feat: mine first");
    const before = git("rev-parse", "HEAD");
    expect(() => git("cherry-pick", theirs)).toThrow();
    write(FILE, "resolved\n");
    git("add", "-A");
    git("-c", "core.editor=true", "cherry-pick", "--continue");
    expect(found(before)).toEqual([]);
  });

  test("is not this work's when it was squash merged", () => {
    mate("one\n");
    git("checkout", "-q", "-b", "mate", "origin/mate");
    commit("feat: their second file", "src/more.ts", "two\n");
    git("update-ref", "refs/remotes/origin/mate", "HEAD");
    git("checkout", "-q", "main");
    git("branch", "-q", "-D", "mate");
    // Read as another checkout's: the reflog names only what was made here.
    git("reflog", "expire", "--expire=now", "--all");
    git("merge", "-q", "--squash", "origin/mate");
    git("commit", "-q", "-m", "feat: all of it");
    refused(git("rev-parse", "--short", "HEAD"));
  });

  test("is not this work's when a branch with no common history has it", () => {
    git("checkout", "-q", "--orphan", "alone");
    git("rm", "-q", "-r", "--cached", ".");
    write(FILE, "follow\n");
    git("add", FILE);
    git("commit", "-q", "-m", "feat: apart");
    git("update-ref", "refs/remotes/origin/alone", "HEAD");
    git("checkout", "-q", "-f", "main");
    git("reflog", "expire", "--expire=now", "--all");
    refused(commit("feat: follow", FILE, "follow\n"));
  });

  test("is this work's when only its own pushed copy has it", () => {
    commit("feat: follow");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("update-ref", "-d", "refs/remotes/origin/main");
    git("update-ref", "refs/remotes/origin/mine", "HEAD");
    git("branch", "backup");
    git("commit", "-q", "--amend", "-m", "feat: follow redirects");
    expect(found(start)).toEqual([git("rev-parse", "--short", "HEAD")]);
  });

  test("cannot be told when another branch holds part of it", () => {
    mate("same\n");
    write(FILE, "same\n");
    write("src/extra.ts", "x\n");
    git("add", "-A");
    git("commit", "-q", "-m", "feat: more than theirs");
    refused(git("rev-parse", "--short", "HEAD"));
  });

  test("is this work's when a branch merely lacks what it deletes", () => {
    git("update-ref", "refs/remotes/origin/old", `${start}~2`);
    const made = commit("feat: new file", "src/new.ts", "x\n");
    git("rm", "-q", "src/new.ts");
    git("commit", "-q", "-m", "feat: drop it");
    git("reflog", "show", "HEAD");
    expect(
      workCommits(root, { ...rolled(), sourceFile: "src/new.ts" }, RECORD)
        .found,
    ).toContain(made);
  });

  test("cannot be told when Git cannot compare", () => {
    const work = commit("feat: follow");
    expect(rollbackRefusal(root, [work], undefined, "deadbeef")).toContain(
      borrowedWords,
    );
  });
});

describe("a rename the index does not hold", () => {
  for (const [name, text] of [
    ["as it was", undefined],
    ["and edited", "feat: client\nfix: block redirects\nmore\n"],
  ] as const)
    test(`is undone whole, moved ${name}`, () => {
      commit("feat: long", FILE, "a\nb\nc\nd\ne\nf\n");
      renameSync(path.join(root, FILE), path.join(root, "src/c2.ts"));
      if (text !== undefined) write("src/c2.ts", "a\nb\nc\nd\ne\nf\ng\n");
      const index = readFileSync(path.join(root, ".git/index"));
      for (const file of [FILE, "src/c2.ts"])
        expect(undoWork(root, file, [])).toBe(
          `undo the rename of ${FILE} to src/c2.ts: bring ${FILE} back with git restore --source=HEAD --staged --worktree -- ${FILE} and delete src/c2.ts with rm -- src/c2.ts (it drops every uncommitted change to those files)`,
        );
      // Reading it left the index alone.
      expect(readFileSync(path.join(root, ".git/index"))).toEqual(index);
      git("restore", "--source=HEAD", "--staged", "--worktree", "--", FILE);
      rmSync(path.join(root, "src/c2.ts"));
      expect(git("status", "--porcelain")).toBe("");
    });

  test("is told below the repository's root", () => {
    const member = path.join(root, "src");
    renameSync(path.join(root, FILE), path.join(root, "src/c2.ts"));
    expect(undoWork(member, "c2.ts", [])).toContain(
      "undo the rename of client.ts to c2.ts",
    );
  });

  test("leaves no copy of the index behind", () => {
    const scratch = mkdtempSync(path.join(tmpdir(), "kibi-scratch-"));
    const was = process.env.TMPDIR;
    process.env.TMPDIR = scratch;
    try {
      renameSync(path.join(root, FILE), path.join(root, "src/c2.ts"));
      expect(undoWork(root, FILE, [])).toContain("undo the rename");
      expect(readdirSync(scratch)).toEqual([]);
    } finally {
      if (was === undefined) Reflect.deleteProperty(process.env, "TMPDIR");
      else process.env.TMPDIR = was;
      rmSync(scratch, { recursive: true, force: true });
    }
  });

  test("is not guessed from a file git tracks although it ignores it", () => {
    write(".gitignore", "kept.log\n");
    write("kept.log", "a\nb\nc\n");
    git("add", "-f", ".gitignore", "kept.log");
    git("commit", "-q", "-m", "chore: keep a log");
    write("src/new.ts", "a\nb\nc\n");
    expect(undoWork(root, "src/new.ts", [])).toBe(
      "delete src/new.ts, which no commit holds yet",
    );
  });

  test("is not guessed in a repository with no index yet", () => {
    const fresh = mkdtempSync(path.join(tmpdir(), "kibi-fresh-"));
    try {
      execFileSync("git", ["init", "-q", fresh]);
      writeFileSync(path.join(fresh, "a.ts"), "x\n");
      expect(undoWork(fresh, "a.ts", [])).toBe(
        "delete a.ts, which no commit holds yet",
      );
    } finally {
      rmSync(fresh, { recursive: true, force: true });
    }
  });
});

describe("undoing code no commit holds", () => {
  const snap = () => git("hash-object", "-w", "--no-filters", "--", FILE);
  const run = (command: string) => {
    for (const part of command.match(
      /git cat-file blob \S+ > \S+?(?=[, ]|$)|git restore --staged -- [^(]*(?= \()/g,
    ) as string[])
      execFileSync("sh", ["-c", part], { cwd: root });
  };

  test("keeps what the file held when it was recorded", () => {
    write(FILE, "the person's edit\n");
    const blob = snap();
    write(FILE, "the person's edit\nthe work\n");
    const command = undoWork(root, FILE, [], false, blob);
    expect(command).toBe(
      `put ${FILE} back as it was when the assumption was recorded with git cat-file blob ${blob} > ${FILE} (it drops what changed in that file since; what it already held then stays)`,
    );
    run(command);
    expect(readFileSync(path.join(root, FILE), "utf8")).toBe(
      "the person's edit\n",
    );
    expect(undoWork(root, FILE, [], false, blob)).toBe(
      `${FILE} is as it was when the assumption was recorded, which is all Kibi kept: take out by hand anything of the work that was already in it`,
    );
  });

  test("unstages what was staged since", () => {
    write(FILE, "the person's edit\n");
    const blob = snap();
    write(FILE, "the work\n");
    git("add", "-A");
    const command = undoWork(root, FILE, [], false, blob);
    expect(command).toContain(
      `then unstage it with git restore --staged -- ${FILE} (`,
    );
    run(command);
    expect(git("diff", "--cached", "--name-only")).toBe("");
    expect(readFileSync(path.join(root, FILE), "utf8")).toBe(
      "the person's edit\n",
    );
  });

  test("puts it under its old name after a rename", () => {
    commit("feat: long", FILE, "a\nb\nc\nd\ne\nf\n");
    write(FILE, "a\nb\nc\nd\ne\nf\ng\n");
    const blob = snap();
    renameSync(path.join(root, FILE), path.join(root, "src/c2.ts"));
    git("add", "-A");
    for (const file of [FILE, "src/c2.ts"])
      expect(undoWork(root, file, [], false, blob)).toContain(
        `git cat-file blob ${blob} > ${FILE}, and delete src/c2.ts, its new name, then unstage it with git restore --staged -- ${FILE} src/c2.ts`,
      );
    expect(existsSync(path.join(root, "src/c2.ts"))).toBe(true);
  });

  test("puts back the old name although it was written again", () => {
    const blob = snap();
    const text = readFileSync(path.join(root, FILE), "utf8");
    git("mv", FILE, "src/c2.ts");
    write(FILE, text);
    expect(undoWork(root, "src/c2.ts", [], false, blob)).toContain(
      `git cat-file blob ${blob} > ${FILE}, and delete src/c2.ts, its new name`,
    );
  });

  test("falls back to HEAD without the blob, and reverts commits as before", () => {
    write(FILE, "follow\n");
    const gone = "0123456789012345678901234567890123456789";
    expect(undoWork(root, FILE, [], false, gone)).toContain(
      `git restore --source=HEAD --staged --worktree -- ${FILE}`,
    );
    const blob = snap();
    const work = commit("feat: follow");
    // Commits after the snapshot are never reverted over it.
    expect(undoWork(root, FILE, [work], false, blob)).toContain(
      `git cat-file blob ${blob} > ${FILE}, then commit it`,
    );
    const record = {
      rollback: [],
      requirementId: "REQ-a",
      kind: "level",
      sourceFile: FILE,
      snapshotBlob: blob,
    } as unknown as Assumption;
    write(FILE, "again\n");
    expect(withRollback(root, record).undo).toContain(
      `git cat-file blob ${blob}`,
    );
  });
});

describe("another branch's change with the work's own on top", () => {
  const BODY = "one\ntwo\nthree\nfour\nfive\nsix\n";
  const rolled = () => ({
    rollback: [] as string[],
    recordedHead: start,
    sourceFile: FILE,
  });
  const refused = () => {
    const mine = git("rev-parse", "--short", "HEAD");
    expect(workCommits(root, rolled(), RECORD)).toEqual({
      named: [],
      found: [],
      unclear: true,
    });
    expect(rollbackRefusal(root, [mine], undefined, start)).toContain(
      "Kibi cannot tell",
    );
  };
  /** A branch this checkout fetched as `ref`, each entry one of its commits. */
  const theirs = (ref: string, ...edits: [string, string][]) => {
    const clone = mkdtempSync(path.join(tmpdir(), "kibi-teammate-"));
    try {
      const there = (...args: string[]) =>
        execFileSync("git", ["-C", clone, ...args], {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        }).trim();
      execFileSync("git", ["clone", "-q", root, clone]);
      there("config", "user.email", "mate@example.com");
      there("config", "user.name", "Mate");
      for (const [file, text] of edits) {
        writeFileSync(path.join(clone, file), text);
        there("add", "-A");
        there("commit", "-q", "-m", `feat: ${file}`);
      }
      git("fetch", "-q", clone, `+HEAD:${ref}`);
    } finally {
      rmSync(clone, { recursive: true, force: true });
    }
  };
  const own = (from: string, to: string) => {
    write(FILE, readFileSync(path.join(root, FILE), "utf8").replace(from, to));
    git("add", "-A");
    git("commit", "-q", "-m", "feat: mine");
  };

  beforeEach(() => {
    start = commit("feat: body", FILE, BODY);
  });

  test("is not named after an edited cherry-pick of a fix", () => {
    theirs("refs/heads/develop", [FILE, BODY.replace("two", "two is safe")]);
    git("cherry-pick", "-n", "develop");
    own("five", "five of mine");
    refused();
  });

  test("is not named after an edited squash of a remote branch", () => {
    theirs(
      "refs/remotes/origin/feat",
      [FILE, BODY.replace("two", "draft")],
      [FILE, BODY.replace("two", "two of theirs")],
    );
    git("merge", "-q", "--squash", "origin/feat");
    own("five", "five of mine");
    refused();
  });

  test("is not named after a squash of a fetched local branch", () => {
    theirs(
      "refs/heads/pr12",
      [FILE, BODY.replace("two", "two of theirs")],
      ["README.md", "their notes\n"],
    );
    git("merge", "-q", "--squash", "pr12");
    own("five", "five of mine");
    refused();
  });

  test("is not named after a squash of what was only fetched", () => {
    theirs("refs/heads/tmp", [FILE, BODY.replace("two", "two of theirs")]);
    const tip = git("rev-parse", "tmp");
    git("branch", "-q", "-D", "tmp");
    writeFileSync(path.join(root, ".git/FETCH_HEAD"), `${tip}\t\tbranch\n`);
    git("merge", "-q", "--squash", "FETCH_HEAD");
    own("five", "five of mine");
    refused();
  });

  test("is named when the other branch's change is not in it", () => {
    theirs("refs/remotes/origin/feat", [FILE, BODY.replace("two", "theirs")]);
    own("five", "five of mine");
    expect(found(start)).toEqual([git("rev-parse", "--short", "HEAD")]);
  });

  test("is not named after an edited cherry-pick of a removal", () => {
    theirs("refs/heads/develop", [FILE, BODY.replace("two\n", "")]);
    git("cherry-pick", "-n", "develop");
    own("five", "five of mine");
    refused();
  });

  test("is not named after a cherry-picked fix whose added line was edited", () => {
    theirs("refs/heads/develop", [FILE, BODY.replace("two", "SECURE")]);
    git("cherry-pick", "-n", "develop");
    write(
      FILE,
      `${readFileSync(path.join(root, FILE), "utf8").replace("SECURE", "SECURE;")}mine\n`,
    );
    git("add", "-A");
    git("commit", "-q", "-m", "feat: mine");
    refused();
  });

  for (const [name, orphan] of [
    ["from the same history", false],
    ["with no history in common", true],
  ] as const)
    test(`is told apart by a file with no lines, ${name}`, () => {
      const bytes = "a\0b";
      git("checkout", "-q", ...(orphan ? ["--orphan"] : ["-b"]), "pr");
      if (orphan) git("rm", "-q", "-r", "--cached", ".");
      write("logo.bin", bytes);
      git("add", "logo.bin");
      git("commit", "-q", "-m", "feat: a picture");
      git("checkout", "-q", "-f", "main");
      // Made by another checkout: the reflog here names none of it.
      git("reflog", "expire", "--expire=now", "--all");
      write("logo.bin", bytes);
      own("five", "five of mine");
      refused();
    });

  test("is told apart by a change of lines that hold no word", () => {
    theirs("refs/heads/develop", [FILE, `${BODY}}}}\n`]);
    git("cherry-pick", "-n", "develop");
    git("commit", "-q", "-m", "feat: braces");
    refused();
  });

  test("is told apart by braces in a file the other branch changed again", () => {
    theirs(
      "refs/heads/develop",
      [FILE, `${BODY}}}}\n`],
      [FILE, `later\n${BODY}}}}\n`],
    );
    git("cherry-pick", "-n", "develop~1");
    git("commit", "-q", "-m", "feat: braces");
    refused();
  });

  /** A branch another checkout made here: the reflog names none of it. */
  const foreign = (ref: string, make: () => void, orphan = false) => {
    git("checkout", "-q", ...(orphan ? ["--orphan"] : ["-b"]), "pr");
    if (orphan) git("rm", "-q", "-r", "--cached", ".");
    make();
    git("update-ref", ref, "HEAD");
    git("checkout", "-q", "-f", "main");
    if (ref !== "refs/heads/pr") git("branch", "-q", "-D", "pr");
    git("reflog", "expire", "--expire=now", "--all");
  };
  const save = (message: string, files: Record<string, string>) => {
    for (const [file, text] of Object.entries(files)) {
      write(file, text);
      git("add", file);
    }
    git("commit", "-q", "-m", message);
    return git("rev-parse", "--short", "HEAD");
  };
  const append = (text: string, file = FILE) =>
    save("feat: mine", {
      [file]: `${readFileSync(path.join(root, file), "utf8")}${text}`,
    });
  const named = (rollback: string[], over: object = {}) =>
    workCommits(root, { ...rolled(), rollback, ...over }, RECORD).named;
  /** A merge on their branch alone changes the file. */
  const settledInAMerge = (orphan: boolean) =>
    foreign(
      "refs/remotes/origin/pr",
      () => {
        save("docs: theirs", { "theirs.md": "theirs\n" });
        git("checkout", "-q", "--orphan", "side");
        git("rm", "-q", "-r", "-f", ".");
        save("docs: side", { "side.md": "side\n" });
        git("checkout", "-q", "pr");
        git(
          "merge",
          "-q",
          "--no-ff",
          "--no-commit",
          "--allow-unrelated-histories",
          "side",
        );
        save("merge side", {
          [FILE]: BODY.replace("two", "two, settled in the merge"),
        });
        git("branch", "-q", "-D", "side");
      },
      orphan,
    );
  const takeAndEdit = () =>
    save("feat: mine", {
      [FILE]: BODY.replace("two", "two, settled in the merge").replace(
        "five",
        "five of mine",
      ),
    });

  for (const [history, orphan] of [
    ["the same history", false],
    ["no history in common", true],
  ] as const)
    test(`is not named after what only a merge changed, edited, from ${history}`, () => {
      settledInAMerge(orphan);
      takeAndEdit();
      refused();
    });

  test("is still told when their branch's whole change cannot be read", () => {
    settledInAMerge(false);
    const blob = git("rev-parse", `origin/pr:${FILE}`);
    rmSync(path.join(root, ".git/objects", blob.slice(0, 2), blob.slice(2)));
    const mine = append("mine\n");
    expect(found(start)).toEqual([mine]);
  });

  test("is named when it repeats a line their branch only holds", () => {
    theirs("refs/heads/develop", [FILE, BODY.replace("one", "one theirs")]);
    const mine = append("three\n");
    expect(found(start)).toEqual([mine]);
  });

  test("is named when it puts a file back as both branches had it", () => {
    theirs("refs/heads/develop", ["README.md", "their notes\n"]);
    const first = save("feat: mine", { [FILE]: BODY.replace("two", "mine") });
    const back = save("feat: back again", { [FILE]: BODY });
    expect(found(start)).toEqual([back, first]);
  });

  test("is not named when any file it writes is as their branch made it", () => {
    start = save("feat: pictures", { "x.bin": "x\0", "y.bin": "y\0" });
    theirs("refs/heads/a-other", ["README.md", "their notes\n"]);
    theirs("refs/heads/b-mate", ["y.bin", "y\0theirs"]);
    const first = save("feat: mine", { "x.bin": "x\0mine" });
    save("feat: both", { "x.bin": "x\0", "y.bin": "y\0theirs" });
    expect(
      workCommits(root, { ...rolled(), sourceFile: "x.bin" }, RECORD).found,
    ).toEqual([first]);
  });

  test("is named beside an unrelated history that holds none of it", () => {
    foreign(
      "refs/heads/pr",
      () => save("docs: apart", { "apart.md": "apart\n" }),
      true,
    );
    const mine = append("mine\n");
    expect(found(start)).toEqual([mine]);
  });

  for (const [history, orphan] of [
    ["their branch deleted too", false],
    ["an unrelated history lacks", true],
  ] as const)
    test(`is not named for deleting an empty file ${history}`, () => {
      start = save("feat: empty", { "empty.txt": "" });
      foreign(
        "refs/heads/pr",
        () => {
          if (orphan) save("docs: apart", { "apart.md": "apart\n" });
          else {
            git("rm", "-q", "empty.txt");
            git("commit", "-q", "-m", "feat: drop it");
          }
        },
        orphan,
      );
      git("rm", "-q", "empty.txt");
      git("commit", "-q", "-m", "feat: drop it too");
      const mine = git("rev-parse", "--short", "HEAD");
      expect(named([mine])).toEqual([]);
    });

  test("tells two lines without a word from one that holds both", () => {
    theirs("refs/heads/develop", [FILE, `${BODY}}\n{\n`]);
    const mine = append("}+{\n");
    expect(found(start)).toEqual([mine]);
  });

  test("compares lines without a word only as one change of the file", () => {
    theirs("refs/heads/develop", [FILE, `${BODY}}\n`]);
    const mine = append("}\n{\n");
    expect(found(start)).toEqual([mine]);
  });

  test("passes over lines without a word beside lines with one", () => {
    theirs("refs/heads/develop", [FILE, `${BODY}their words\n}\n`]);
    const mine = append("mine words\n}\n");
    expect(found(start)).toEqual([mine]);
  });

  test("is not named after their line at another indentation", () => {
    theirs("refs/heads/develop", [FILE, `${BODY}    guard the call\n`]);
    append("guard the call\n");
    refused();
  });

  test("keeps each commit's lines without a word as its own", () => {
    theirs(
      "refs/heads/develop",
      [FILE, `${BODY}}\n`],
      [FILE, `${BODY.replace("one", "one theirs")}}\n`],
    );
    const words = save("feat: words", {
      [FILE]: BODY.replace("three", "three mine"),
    });
    const braces = append("}\n");
    expect(named([words, braces])).toEqual([words]);
  });

  test("tells the files of a commit apart", () => {
    const notes = readFileSync(path.join(root, "README.md"), "utf8");
    foreign("refs/heads/pr", () =>
      save("feat: theirs", {
        "README.md": `${notes}same words\n`,
        [FILE]: `${BODY}theirs alone\n`,
      }),
    );
    const mine = save("feat: mine", {
      "README.md": `${notes}mine alone\n`,
      [FILE]: `${BODY}same words\n`,
    });
    expect(found(start)).toEqual([mine]);
  });

  test("reads the commits of the line asked about, checked out or not", () => {
    theirs("refs/heads/develop", [FILE, BODY.replace("two", "two is safe")]);
    git("checkout", "-q", "-b", "work");
    save("feat: mine", {
      [FILE]: BODY.replace("two", "two is safe").replace("five", "5 of mine"),
    });
    git("checkout", "-q", "main");
    expect(workCommits(root, rolled(), RECORD, "work")).toEqual({
      named: [],
      found: [],
      unclear: true,
    });
  });

  const defaultBranchAt = (at: string) => {
    git("update-ref", "refs/remotes/origin/main", at);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  };

  test("is not named when the default branch already has its change", () => {
    git("checkout", "-q", "-b", "side");
    own("two", "two mine");
    defaultBranchAt("HEAD");
    git("checkout", "-q", "main");
    write(FILE, BODY.replace("two", "two mine").replace("five", "5 of mine"));
    git("add", "-A");
    git("commit", "-q", "-m", "feat: mine again");
    refused();
  });

  test("is named when only its own commits repeat a line", () => {
    defaultBranchAt(start);
    const first = append("again words\n");
    const second = save("feat: drop", { [FILE]: BODY });
    const third = append("again words\n");
    expect(found(start)).toEqual([third, second, first]);
  });

  test("is not named after taking what only a merge commit changed", () => {
    git("checkout", "-q", "-b", "side");
    commit("docs: side", "side.md");
    git("checkout", "-q", "main");
    git("checkout", "-q", "-b", "pr");
    commit("docs: theirs", "theirs.md");
    git("merge", "-q", "--no-ff", "--no-commit", "side");
    write(FILE, BODY.replace("two", "two, settled in the merge"));
    git("add", "-A");
    git("commit", "-q", "-m", "merge side");
    git("checkout", "-q", "main");
    // Made by another checkout: the reflog here names none of it.
    git("reflog", "expire", "--expire=now", "--all");
    git("checkout", "pr", "--", FILE);
    own("five", "five of mine");
    refused();
  });
});

describe("undoing commits made after a snapshot", () => {
  const OTHER = "src/other.ts";
  const HELD = "a\nb\nthe person's edit\n";
  const snap = () => git("hash-object", "-w", "--no-filters", "--", FILE);
  const restore = (blob: string) => `git cat-file blob ${blob} > ${FILE}`;

  beforeEach(() => {
    start = commit("feat: base", FILE, "a\nb\n");
    write(FILE, HELD);
  });

  test("puts the file back instead of reverting", () => {
    const blob = snap();
    const work = commit("feat: work", FILE, `${HELD}more\n`);
    const command = undoWork(root, FILE, [work], false, blob);
    expect(command).toBe(
      `put ${FILE} back as it was when the assumption was recorded with ${restore(blob)}, then commit it (do not git revert ${work}: that would also remove what ${FILE} held before)`,
    );
    execFileSync("sh", ["-c", restore(blob)], { cwd: root });
    git("commit", "-q", "-am", "feat: back");
    expect(readFileSync(path.join(root, FILE), "utf8")).toBe(HELD);
  });

  test("leaves a file alone that the commits left as recorded", () => {
    const blob = snap();
    git("commit", "-q", "-am", "feat: as recorded");
    const work = git("rev-parse", "--short", "HEAD");
    expect(undoWork(root, FILE, [work], false, blob)).toBe(
      `${FILE} is as it was when the assumption was recorded, which is all Kibi kept: take out by hand anything of the work that was already in it (do not git revert ${work}: that would also remove what ${FILE} held before)`,
    );
  });

  test("reverts other commits and names what else was changed", () => {
    const blob = snap();
    write(OTHER, "x\n");
    git("add", OTHER);
    git("commit", "-q", "-m", "feat: other");
    const alone = git("rev-parse", "--short", "HEAD");
    write(OTHER, "y\n");
    const mixed = commit("feat: both", FILE, `${HELD}more\n`);
    const command = undoWork(root, FILE, [alone, mixed], false, blob);
    expect(command).toStartWith(`git revert ${alone}, then put ${FILE} back`);
    expect(command).toEndWith(
      `; ${mixed} also changed ${OTHER}: take that out by hand`,
    );
    // Commits that leave the file alone are reverted as ever.
    expect(undoWork(root, FILE, [alone], false, blob)).toContain(
      `git revert ${alone}`,
    );
  });

  const restored = (blob: string, work: string) =>
    `put ${FILE} back as it was when the assumption was recorded with ${restore(blob)}, then commit it (do not git revert ${work}: that would also remove what ${FILE} held before)`;

  test("puts the file back when only HEAD or only the tree holds it", () => {
    const blob = snap();
    const recorded = commit("feat: as recorded", FILE, HELD);
    write(FILE, "edited since\n");
    expect(undoWork(root, FILE, [recorded], false, blob)).toBe(
      restored(blob, recorded),
    );
    const work = commit("feat: work", FILE, `${HELD}more\n`);
    write(FILE, HELD);
    expect(undoWork(root, FILE, [work], false, blob)).toBe(
      restored(blob, work),
    );
  });

  test("puts back a file the tree or HEAD no longer has", () => {
    const blob = snap();
    const work = commit("feat: work", FILE, `${HELD}more\n`);
    rmSync(path.join(root, FILE));
    expect(undoWork(root, FILE, [work], false, blob)).toBe(
      restored(blob, work),
    );
    git("commit", "-q", "-am", "feat: drop it");
    expect(undoWork(root, FILE, [work], false, blob)).toBe(
      restored(blob, work),
    );
  });

  test("knows its copy in the form a commit stores", () => {
    write(".gitattributes", "*.ts text\n");
    write(FILE, "a\r\nthe person's edit\r\n");
    const blob = snap();
    git("add", "-A");
    git("commit", "-q", "-m", "feat: as recorded");
    const work = git("rev-parse", "--short", "HEAD");
    expect(undoWork(root, FILE, [work], false, blob)).toStartWith(
      `${FILE} is as it was when the assumption was recorded`,
    );
  });

  test("knows its copy as it is when no commit form can be made", () => {
    const past = new Date("2020-01-01T00:00:00Z");
    utimesSync(path.join(root, FILE), past, past);
    const blob = snap();
    git("add", FILE);
    git("commit", "-q", "-m", "feat: as recorded");
    const work = git("rev-parse", "--short", "HEAD");
    git("config", "filter.broken.clean", "false");
    git("config", "filter.broken.required", "true");
    write(".git/info/attributes", "*.ts filter=broken\n");
    expect(undoWork(root, FILE, [work], false, blob)).toStartWith(
      `${FILE} is as it was when the assumption was recorded`,
    );
  });

  test("lists every commit and file it has to name", () => {
    const blob = snap();
    const save = (file: string) => {
      write(file, `${file}\n`);
      git("add", file);
    };
    const done = () => {
      git("commit", "-q", "-m", "feat: more");
      return git("rev-parse", "--short", "HEAD");
    };
    save("one.md");
    const first = done();
    save("two.md");
    const second = done();
    save("a.md");
    write(FILE, `${HELD}1\n`);
    git("add", FILE);
    const third = done();
    save("b.md");
    write(FILE, `${HELD}2\n`);
    git("add", FILE);
    const fourth = done();
    expect(
      undoWork(root, FILE, [first, second, third, fourth], false, blob),
    ).toBe(
      `git revert ${second} ${first}, then put ${FILE} back as it was when the assumption was recorded with ${restore(blob)}, then commit it (do not git revert ${fourth} ${third}: that would also remove what ${FILE} held before); ${fourth} ${third} also changed b.md, a.md: take that out by hand`,
    );
  });

  test("never falls back to a revert once the copy is gone", () => {
    const gone = "0123456789012345678901234567890123456789";
    const work = commit("feat: work", FILE, `${HELD}more\n`);
    expect(undoWork(root, FILE, [work], false, gone)).toBe(
      `take the work out of ${FILE} by hand (Kibi's copy from when the assumption was recorded is gone; do not git revert ${work}: that would also remove what ${FILE} held before)`,
    );
  });
});

describe("whether a kept copy's changes are all gone", () => {
  const BASE = "a\nb\nc\nd\n";
  const keep = (text: string) => {
    write(FILE, text);
    return git("hash-object", "-w", "--no-filters", "--", FILE);
  };
  const gone = (blob: string, over: object = {}) =>
    copyReversed(root, {
      rollback: [],
      recordedHead: start,
      sourceFile: FILE,
      snapshotBlob: blob,
      ...over,
    });

  beforeEach(() => {
    start = commit("feat: base", FILE, BASE);
  });

  test("is so when the file is as the start had it, or changed elsewhere", () => {
    const blob = keep("a\nb work\nc\nd\n");
    write(FILE, BASE);
    expect(gone(blob)).toBe(true);
    write(FILE, `${BASE}other\n`);
    expect(gone(blob)).toBe(true);
  });

  test("is not so while any of the tip, index or tree holds the change", () => {
    const blob = keep("a\nb work\nc\nd\n");
    expect(gone(blob)).toBe(false);
    git("add", FILE);
    write(FILE, BASE);
    expect(gone(blob)).toBe(false);
    git("commit", "-q", "-m", "feat: work");
    git("add", FILE);
    expect(gone(blob)).toBe(false);
  });

  test("is not so after an edit where the copy removed or added lines", () => {
    const removed = keep("a\nc\nd\n");
    write(FILE, "a\nc\nd\n");
    expect(gone(removed)).toBe(false);
    const added = keep("a\nb\nwork\nc\nd\n");
    write(FILE, "a\nb\n  work\nc\nd\n");
    expect(gone(added)).toBe(false);
    write(FILE, "a\nb\nc\nd\n  work\n");
    expect(gone(added)).toBe(false);
  });

  for (const [what, line] of [
    ["a blank line", ""],
    ["a brace", "}"],
  ] as const)
    test(`is not so while ${what} the copy inserted is still there`, () => {
      const inserted = BASE.replace("b\n", `b\n${line}\n`);
      const blob = keep(inserted);
      git("commit", "-q", "-m", "feat: work", "--", FILE);
      git("revert", "--no-edit", "HEAD");
      expect(gone(blob)).toBe(true);
      // No word tells it apart, so only where it was inserted does.
      write(FILE, inserted);
      expect(gone(blob)).toBe(false);
    });

  const lines = (count: number, over: Record<number, string> = {}) =>
    Array.from(
      { length: count },
      (_, index) => `${over[index + 1] ?? `line ${index + 1}`}\n`,
    ).join("");
  /** A start of `count` lines, and a copy that changed the ones in `over`. */
  const long = (count: number, over: Record<number, string>) => {
    start = commit("feat: long", FILE, lines(count));
    return keep(lines(count, over));
  };

  test("is so beside changes before, after and of lines like the start's", () => {
    const blob = long(8, { 3: "work" });
    write(FILE, lines(8, { 1: "other" }));
    expect(gone(blob)).toBe(true);
    write(FILE, `${lines(8)}line 1\n`);
    expect(gone(blob)).toBe(true);
  });

  test("is not so while one of the changed places is still changed", () => {
    const blob = long(8, { 2: "work two", 6: "work six" });
    write(FILE, lines(8, { 6: "edited six" }));
    expect(gone(blob)).toBe(false);
    write(FILE, lines(8, { 1: "other", 6: "edited six" }));
    expect(gone(blob)).toBe(false);
  });

  test("is not so while one added line is still anywhere", () => {
    const blob = keep("a\nfirst work\nb\nc\nd\nsecond work\n");
    write(FILE, `${BASE}first work\n`);
    expect(gone(blob)).toBe(false);
  });

  test("covers every line of a change, and no more of the next", () => {
    const blob = long(8, { 3: "w3", 4: "w4", 5: "w5", 6: "w6" });
    write(FILE, lines(8, { 6: "edited" }));
    expect(gone(blob)).toBe(false);
  });

  test("reads line numbers and counts of more than one digit", () => {
    const work = Object.fromEntries(
      Array.from({ length: 12 }, (_, index) => [index + 12, `work ${index}`]),
    );
    const blob = long(30, work);
    write(FILE, lines(30, { 1: "other" }));
    expect(gone(blob)).toBe(true);
    write(FILE, lines(30, { 23: "edited" }));
    expect(gone(blob)).toBe(false);
  });

  test("takes a hunk's range only from the head of the hunk", () => {
    const blob = long(8, { 5: "see @@ -1 there" });
    write(FILE, lines(8, { 1: "other" }));
    expect(gone(blob)).toBe(true);
  });

  test("does not count a wordless line that turns up elsewhere", () => {
    const blob = keep("a\nb\n}\nc\nd\n");
    write(FILE, `${BASE}}\n`);
    expect(gone(blob)).toBe(true);
  });

  test("counts a line again at any indentation", () => {
    const base = "  work\na\nb\nc\nd\ne\nf\ng\n";
    start = commit("feat: indented", FILE, base);
    const blob = keep(base.replace("b\n", "b\n  work\n"));
    write(FILE, `${base}  work\n`);
    expect(gone(blob)).toBe(false);
  });

  test("is not so when nothing tells the copy or the file from the start", () => {
    const same = keep(BASE);
    write(FILE, "a\nother\nc\nd\n");
    expect(gone(same)).toBe(false);
    const text = keep("a\nb work\nc\nd\n");
    write(FILE, "a\0bytes\n");
    expect(gone(text)).toBe(false);
  });

  test("is not told without the start, the copy or the file", () => {
    const blob = keep("a\nb work\nc\nd\n");
    write(FILE, BASE);
    for (const missing of [
      { sourceFile: undefined },
      { recordedHead: undefined },
      { snapshotBlob: undefined },
      { snapshotBlob: "0123456789012345678901234567890123456789" },
    ])
      expect(gone(blob, missing)).toBe(false);
    rmSync(path.join(root, FILE));
    expect(gone(blob)).toBe(false);
    expect(gone(blob, { recordedHead: undefined })).toBe(false);
  });

  test("is not told for what is not text", () => {
    const blob = keep("a\0work\n");
    write(FILE, "a\0other\n");
    git("add", FILE);
    git("commit", "-q", "-m", "feat: bytes");
    expect(gone(blob)).toBe(false);
  });

  test("is so for a file only the work had, once it is nowhere", () => {
    const own = "src/new.ts";
    write(own, "work\n");
    const blob = git("hash-object", "-w", "--no-filters", "--", own);
    expect(gone(blob, { sourceFile: own })).toBe(false);
    rmSync(path.join(root, own));
    expect(gone(blob, { sourceFile: own })).toBe(true);
    expect(gone(blob, { sourceFile: own, recordedHead: `^${start}` })).toBe(
      false,
    );
  });
});

describe("reverting commits of work taken with a kept copy", () => {
  const LINES = "one\ntwo\nthree\nfour\nfive\n";
  const W1 = LINES.replace("one", "one W1");
  const BOTH = W1.replace("five", "five W2");
  const record = () => {
    write(FILE, W1);
    return {
      version: 1,
      kind: "code_contradiction",
      requirementId: "REQ-a",
      sourceFile: FILE,
      symbol: "client",
      rollback: [],
      recordedHead: start,
      snapshotBlob: git("hash-object", "-w", "--no-filters", "--", FILE),
      baseFileHash: assumptionFileHash(W1),
      workFileHash: assumptionFileHash(W1),
    } as unknown as Assumption;
  };
  const work = (text: string) => {
    write(FILE, text);
    git("commit", "-q", "-m", "feat: work", "--", FILE);
    git("revert", "--no-edit", "HEAD");
  };

  beforeEach(() => {
    start = commit("feat: lines", FILE, LINES);
  });

  test("closes when all of it was committed and is reverted", () => {
    const taken = record();
    work(BOTH);
    expect(assumptionReversed(root, taken)).toBe(true);
  });

  test("stays open when the file is back to its base with a copy kept", () => {
    const taken = { ...record(), baseFileHash: assumptionFileHash(LINES) };
    write(FILE, LINES);
    expect(assumptionReversed(root, taken)).toBe(false);
    expect(
      assumptionReversed(root, { ...taken, snapshotBlob: undefined }),
    ).toBe(true);
  });

  test("stays open when only the later part was committed and is reverted", () => {
    const taken = record();
    work(LINES.replace("five", "five W2"));
    write(FILE, W1);
    expect(assumptionReversed(root, taken)).toBe(false);
    expect(assumptionRollbackText(taken)).toBe(
      "undo the uncommitted edit (putting the copy back does not close the assumption; the person's answer does)",
    );
  });
});
