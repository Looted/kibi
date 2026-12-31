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
  recordedCommits,
  rollbackRefusal,
  undoWork,
  workCommits,
  workReverted,
} from "../src/assumption-rollback.js";
import {
  type Assumption,
  assumptionRollbackText,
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

  test("survive history simplification of a merged side", () => {
    // The merge ends with the other side's text, so the default log follows
    // that side alone and drops the commits of this line.
    teammate("same\n");
    const mine = commit("feat: follow", FILE, "mine\n");
    const back = commit("feat: as they have it", FILE, "same\n");
    git("merge", "-q", "--no-ff", "--no-edit", "develop");
    expect(found(start)).toEqual([back, mine]);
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
