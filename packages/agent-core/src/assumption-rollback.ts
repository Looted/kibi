/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * How the work of an assumption is undone. A command names only commits this
 * checkout made on the branch's own line since the assumption was recorded,
 * never one from a merged side, a fast-forward, or origin's default branch.
 * Nor does it name a commit of which any part is another branch's, such as a
 * cherry-pick or a squash merge, edited or not. Work that no commit holds yet is undone in
 * the work tree; where the commits cannot be told apart, Kibi says so and names
 * none. Ids read from a record are checked and never read as options.
 */

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { recordedDefaultBranch } from "./code-drift.js";

/** What of a record says which commits are its own. */
export type RolledWork = Readonly<{
  rollback: readonly string[];
  behaviourCommit?: string | undefined;
  /** HEAD when the assumption was first recorded. */
  recordedHead?: string | undefined;
  sourceFile?: string | undefined;
  /** The blob of the file as it was when recorded about uncommitted code. */
  snapshotBlob?: string | undefined;
}>;

/** A commit or blob id, short or full, of either of Git's hash lengths. */
export const COMMIT_ID = /^(?:[0-9a-f]{7,40}|[0-9a-f]{64})$/i;

/** `value` when it is a commit id, or a commit id's parent as `id^`. */
function revision(value: string | undefined): string | undefined {
  return value !== undefined && COMMIT_ID.test(value.replace(/\^$/, ""))
    ? value
    : undefined;
}

function git(
  workspaceRoot: string,
  args: readonly string[],
  options: Readonly<{
    input?: string | undefined;
    env?: NodeJS.ProcessEnv;
  }> = {},
): string | undefined {
  const result = spawnSync("git", args as string[], {
    cwd: workspaceRoot,
    encoding: "utf8",
    // rationale: only silences git's stderr.
    // Stryker disable next-line ArrayDeclaration
    stdio: ["pipe", "pipe", "ignore"],
    input: options.input,
    env: options.env,
    maxBuffer: 64 * 1024 * 1024,
  });
  return result.status === 0 ? result.stdout : undefined;
}

function fullCommit(workspaceRoot: string, name: string): string | undefined {
  return git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--quiet",
    // The name may come from a record; it is never read as an option.
    "--end-of-options",
    `${name}^{commit}`,
  ])?.trim();
}

function isAncestor(
  workspaceRoot: string,
  commit: string,
  of: string,
): boolean {
  return (
    git(workspaceRoot, [
      "merge-base",
      "--is-ancestor",
      "--end-of-options",
      commit,
      of,
    ]) !== undefined
  );
}

/** Why `entry` can never be reverted as the work; undefined when it can. */
function neverWork(
  workspaceRoot: string,
  entry: string,
  behaviourCommit: string | undefined,
): string | undefined {
  if (!COMMIT_ID.test(entry)) return "is not a commit id";
  const full = fullCommit(workspaceRoot, entry);
  if (full === undefined) return "is not a commit in this repository";
  // rationale: Git finds no commit named undefined.
  // Stryker disable next-line ConditionalExpression
  return behaviourCommit !== undefined &&
    COMMIT_ID.test(behaviourCommit) &&
    isAncestor(workspaceRoot, full, behaviourCommit)
    ? `is ${behaviourCommit}, the commit whose behaviour this record is about, or older: reverting it would undo code that was there before the work`
    : undefined;
}

/**
 * The commits this checkout made itself, as HEAD's reflog tells them. A commit
 * that arrived by a fetch, a merge, a fast-forward, a rebase or a cherry-pick
 * is not one.
 */
function madeHere(workspaceRoot: string): Set<string> {
  const log = String(
    git(workspaceRoot, ["log", "-g", "--format=%H%x1f%gs", "HEAD", "--"]),
  );
  return new Set(
    log
      .split("\n")
      .map((line) => line.split("\x1f"))
      .filter(([, how]) =>
        /^commit( \((?!cherry-pick)[^)]*\))?:/.test(how as string),
      )
      .map(([full]) => full as string),
  );
}

/**
 * The commits of the line `tip` itself has followed since `recordedHead`, which
 * the default branch lacks, newest first: no merge commit, nothing that only a
 * merged side holds, and no revert. With `file`, the ones that touch it.
 */
function lineSinceRecorded(
  workspaceRoot: string,
  recordedHead: string,
  tip: string,
  file?: string,
): { short: string; full: string }[] {
  const branch = recordedDefaultBranch(workspaceRoot);
  // A failed log reads "undefined", which is no commit's three fields.
  return String(
    git(workspaceRoot, [
      "log",
      "--first-parent",
      "--no-merges",
      "--full-history",
      "--format=%h%x1f%H%x1f%B%x1e",
      "--end-of-options",
      `${recordedHead}..${tip}`,
      ...(branch === undefined ? [] : [`^${branch}`]),
      "--",
      ...(file === undefined ? [] : [file]),
    ]),
  )
    .split("\x1e")
    .map((block) => block.trim().split("\x1f"))
    .filter((fields) => fields.length === 3)
    .filter(
      ([, , body]) => !/This reverts commit [0-9a-f]{40}/.test(body as string),
    )
    .map(([short, full]) => ({ short: short as string, full: full as string }));
}

/** The paths `commit` changes, each with the blob it writes (zeros: deleted). */
function written(
  workspaceRoot: string,
  commit: string,
): { file: string; blob: string }[] {
  const fields = String(
    git(workspaceRoot, [
      "diff-tree",
      "-r",
      "--root",
      "--no-commit-id",
      "--no-renames",
      "-z",
      "--end-of-options",
      commit,
    ]),
  ).split("\0");
  const changes: { file: string; blob: string }[] = [];
  for (let index = 0; index + 1 < fields.length; index += 2)
    changes.push({
      file: fields[index + 1] as string,
      blob: (fields[index] as string).split(" ")[3] as string,
    });
  return changes;
}

const PATCH = [
  "-p",
  "-U0",
  "--no-renames",
  "--no-ext-diff",
  "--no-textconv",
  "--no-color",
  "--src-prefix=a/",
  "--dst-prefix=b/",
] as const;

/**
 * The parts of each change in `patch`, by the commit that a `\x01<id>` line
 * names (empty without one): a file and one line it adds or removes that holds
 * a word or a number. A file's change with no such line is one part, whole.
 */
function changeParts(patch: string): Map<string, Set<string>> {
  const changes = new Map<string, Set<string>>();
  let commit = "";
  // rationale: a patch opens with a commit or file line, which sets or resets these.
  // Stryker disable next-line StringLiteral
  let file = "";
  // rationale: the patch's first line resets it.
  // Stryker disable next-line BooleanLiteral
  let inHunk = false;
  // rationale: the patch's first line resets it.
  // Stryker disable next-line ArrayDeclaration
  let plain: string[] = [];
  // rationale: the patch's first line resets it.
  // Stryker disable next-line BooleanLiteral
  let worded = false;
  const parts = () => {
    const known = changes.get(commit) ?? new Set<string>();
    changes.set(commit, known);
    return known;
  };
  const endFile = () => {
    if (!worded && plain.length > 0)
      parts().add(`${file}\n=${plain.join("\n")}`);
    plain = [];
    worded = false;
    inHunk = false;
  };
  for (const line of patch.split("\n")) {
    if (line.startsWith("\x01")) {
      endFile();
      commit = line.slice(1);
    } else if (line.startsWith("diff --git ")) {
      endFile();
      file = line;
    } else if (line.startsWith("@@")) inHunk = true;
    else if (
      inHunk &&
      // rationale: a hunk holds no other line with a sign in it.
      // Stryker disable next-line Regex
      /^[+-]/.test(line)
    ) {
      if (/[\p{L}\p{N}]/u.test(line)) {
        worded = true;
        parts().add(`${file}\n${line[0]}${line.slice(1).trim()}`);
      } else plain.push(line);
    }
  }
  endFile();
  return changes;
}

/** The change parts of what `git <command> <args>` shows; undefined if none can be. */
function partsOf(
  workspaceRoot: string,
  command: "log" | "diff",
  args: readonly string[],
): Map<string, Set<string>> | undefined {
  const patch = git(workspaceRoot, [
    "-c",
    "core.quotePath=false",
    command,
    ...PATCH,
    // rationale: git diff ignores the two options of git log.
    // Stryker disable next-line ConditionalExpression
    ...(command === "log" ? ["--no-merges", "--format=%x01%H"] : []),
    ...args,
  ]);
  return patch === undefined ? undefined : changeParts(patch);
}

/** The blob at each `ref:path` of `names`; zeros where there is none. */
function blobsAt(workspaceRoot: string, names: readonly string[]): string[] {
  return String(
    git(workspaceRoot, ["cat-file", "--batch-check"], {
      input: `${names.join("\n")}\n`,
    }),
  )
    .split("\n")
    .map((line) =>
      line.endsWith(" missing")
        ? "0".repeat(40)
        : (line.split(" ")[0] as string),
    );
}

/**
 * The tips of other work since `start`: of each local and remote branch, and of
 * the last fetch, that holds a commit this checkout did not make or is on the
 * default branch.
 */
function foreignTips(
  workspaceRoot: string,
  start: string,
  mine: ReadonlySet<string>,
  shared: (commit: string) => boolean,
): string[] {
  const listed = String(
    git(workspaceRoot, [
      "for-each-ref",
      "--format=%(objectname)",
      // rationale: a ref the start already holds has nothing to find in it.
      // Stryker disable next-line StringLiteral
      `--no-merged=${start}`,
      "refs/heads",
      "refs/remotes",
    ]),
  ).split("\n");
  const fetched = fullCommit(workspaceRoot, "FETCH_HEAD");
  return [...new Set([...listed, fetched ?? ""])].filter(
    (tip) =>
      tip !== "" &&
      (shared(tip) ||
        String(
          git(workspaceRoot, [
            "rev-list",
            "--end-of-options",
            tip,
            `^${start}`,
          ]),
        )
          .split("\n")
          .some((commit) => commit !== "" && !mine.has(commit))),
  );
}

/** Where `tip` parted from `commit`; undefined when they share no history. */
function partedAt(
  workspaceRoot: string,
  tip: string,
  commit: string,
): string | undefined {
  return git(workspaceRoot, [
    "merge-base",
    "--end-of-options",
    tip,
    commit,
  ])?.trim();
}

/**
 * True when a file `commit` writes is on one of `tips` just as it wrote it, and
 * was otherwise where the two parted: that branch made the same change.
 */
function heldByTip(
  workspaceRoot: string,
  commit: string,
  tips: readonly string[],
): boolean {
  const changes = written(workspaceRoot, commit);
  const there = blobsAt(
    workspaceRoot,
    tips.flatMap((tip) => changes.map(({ file }) => `${tip}:${file}`)),
  );
  return tips.some((tip, at) => {
    const same = changes.filter(
      ({ blob }, index) => there[at * changes.length + index] === blob,
    );
    if (same.length === 0) return false;
    const base = partedAt(workspaceRoot, tip, commit);
    // Histories with nothing in common: the branch made all it holds.
    if (base === undefined) return true;
    const before = blobsAt(
      workspaceRoot,
      same.map(({ file }) => `${base}:${file}`),
    );
    return same.some(({ blob }, index) => before[index] !== blob);
  });
}

/**
 * The commits among `commits` of which any part is not this work's alone: a
 * line they add or remove is also added or removed by a commit this checkout
 * did not make, or by all another branch changed since `start`, or a file they
 * write is on such a branch as they wrote it. All of them when Git cannot
 * compare. It errs towards borrowed: Kibi then says it cannot tell.
 */
function borrowed(
  workspaceRoot: string,
  commits: readonly string[],
  start: string,
  tip: string,
  mine: ReadonlySet<string>,
): Set<string> {
  // rationale: only saves the git calls.
  // Stryker disable next-line ConditionalExpression
  if (commits.length === 0) return new Set();
  const branch = recordedDefaultBranch(workspaceRoot);
  const shared = (commit: string) =>
    // rationale: Git finds no commit named undefined.
    // Stryker disable next-line ConditionalExpression
    branch !== undefined && isAncestor(workspaceRoot, commit, branch);
  const own = partsOf(workspaceRoot, "log", [
    "--no-walk",
    "--end-of-options",
    ...commits,
  ]);
  // rationale: only narrows the logs and diffs; each part names its file.
  // Stryker disable next-line ArrayDeclaration
  const files = [
    ...new Set(
      commits.flatMap((commit) =>
        written(workspaceRoot, commit).map(
          ({ file }) => `:(top,literal)${file}`,
        ),
      ),
    ),
  ];
  const tips = foreignTips(workspaceRoot, start, mine, shared);
  const others = partsOf(workspaceRoot, "log", [
    "--full-history",
    "--branches",
    "--remotes",
    "--end-of-options",
    tip,
    ...tips,
    `^${start}`,
    "--",
    ...files,
  ]);
  // rationale: git reads the work's own commits wherever it reads the others.
  // Stryker disable next-line ConditionalExpression
  if (own === undefined || others === undefined) return new Set(commits);
  const emptyTree = String(
    // Nothing is written to its input, so it hashes the tree with no entries.
    git(workspaceRoot, ["hash-object", "-t", "tree", "--stdin"]),
  ).trim();
  // All a branch changed at once, which is what a squash merge brings.
  const whole = tips.map((head) => ({
    head,
    parts: partsOf(workspaceRoot, "diff", [
      "--end-of-options",
      partedAt(workspaceRoot, head, start) ?? emptyTree,
      head,
      "--",
      ...files,
    ])?.get(""),
  }));
  return new Set(
    commits.filter((commit) => {
      // rationale: no other change holds a made-up part.
      // Stryker disable next-line ArrayDeclaration
      const parts = [...(own.get(commit) ?? [])];
      const elsewhere = tips.filter(
        (head) => !isAncestor(workspaceRoot, commit, head),
      );
      const holds = (theirs: ReadonlySet<string> | undefined) =>
        theirs !== undefined && parts.some((part) => theirs.has(part));
      return (
        [...others].some(
          // The work's own commits are mine and unshared, so none is held.
          ([other, theirs]) =>
            holds(theirs) && (!mine.has(other) || shared(other)),
        ) ||
        whole.some(
          ({ head, parts: theirs }) =>
            elsewhere.includes(head) && holds(theirs),
        ) ||
        heldByTip(workspaceRoot, commit, elsewhere)
      );
    }),
  );
}

/**
 * Why `entry` is not a commit the work has made so far; undefined when it is.
 * The work starts at `recordedHead`, HEAD as the assumption is first recorded.
 */
function foreignCommit(
  workspaceRoot: string,
  entry: string,
  behaviourCommit: string | undefined,
  recordedHead: string,
): string | undefined {
  const never = neverWork(workspaceRoot, entry, behaviourCommit);
  if (never !== undefined) return never;
  if (fullCommit(workspaceRoot, `${entry}^2`) !== undefined)
    return "is a merge commit";
  if (!isAncestor(workspaceRoot, entry, "HEAD"))
    return "is not a commit of the current branch";
  if (isAncestor(workspaceRoot, entry, recordedHead))
    return "was already on the branch before the assumption was recorded";
  const branch = recordedDefaultBranch(workspaceRoot);
  // rationale: Git finds no commit named undefined.
  // Stryker disable next-line ConditionalExpression
  if (branch !== undefined && isAncestor(workspaceRoot, entry, branch))
    return "is already on the default branch, so it is not this work's";
  const full = fullCommit(workspaceRoot, entry) as string;
  const mine = madeHere(workspaceRoot);
  if (!mine.has(full))
    return "was not made in this checkout, so Kibi cannot tell that it is this work's";
  return borrowed(workspaceRoot, [full], recordedHead, "HEAD", mine).has(full)
    ? "holds, at least in part, a change another branch already has, such as a cherry-pick or a squash merge, so Kibi cannot tell that it is this work's"
    : undefined;
}

/**
 * The refusal of a `rollback` an agent sent with anything but its own commits
 * since the assumption was first recorded; undefined when every entry is one.
 */
export function rollbackRefusal(
  workspaceRoot: string,
  rollback: unknown,
  behaviourCommit?: string,
  recordedHead = "HEAD",
): string | undefined {
  const given = rollback ?? [];
  if (
    !Array.isArray(given) ||
    !given.every((entry) => typeof entry === "string")
  )
    return "rollback must be a list of commit ids";
  for (const entry of given as string[]) {
    const reason = foreignCommit(
      workspaceRoot,
      entry,
      behaviourCommit,
      recordedHead,
    );
    if (reason !== undefined)
      return `rollback lists only commits that carry your own work, and ${JSON.stringify(entry)} ${reason}. Send it again without rollback: Kibi works out how to undo the work itself, from your commits that touch the file or, before there are any, from the work tree`;
  }
  return undefined;
}

/**
 * The commits since `recordedHead` that touch the record's file: up to the one
 * that committed the record at `recordFile`, since the work is committed with
 * it, else up to `tip`.
 */
function touchingWork(
  workspaceRoot: string,
  work: RolledWork,
  recordFile: string,
  tip: string,
): { short: string; full: string }[] {
  const { sourceFile } = work;
  const recordedHead = revision(work.recordedHead);
  // rationale: without either, the git calls below find nothing.
  // Stryker disable next-line ConditionalExpression,LogicalOperator
  if (recordedHead === undefined || sourceFile === undefined) return [];
  if (!isAncestor(workspaceRoot, recordedHead, tip)) return [];
  const committed = git(workspaceRoot, [
    "log",
    "--first-parent",
    "--full-history",
    "--diff-filter=A",
    "--format=%H",
    "--end-of-options",
    `${recordedHead}..${tip}`,
    "--",
    recordFile,
  ])
    ?.trim()
    .split("\n")
    .pop();
  const upTo = (to: string) =>
    lineSinceRecorded(workspaceRoot, recordedHead, to, sourceFile);
  const upToRecord = committed ? upTo(committed) : [];
  return upToRecord.length > 0 ? upToRecord : upTo(tip);
}

/**
 * The commits that may carry a record's work under `tip`, however they got
 * there: what has to be reverted before the record counts as undone.
 */
export function recordedCommits(
  workspaceRoot: string,
  work: RolledWork,
  recordFile: string,
  tip = "HEAD",
): { named: string[]; found: string[] } {
  return {
    named: work.rollback.filter(
      (entry) =>
        neverWork(workspaceRoot, entry, work.behaviourCommit) === undefined,
    ),
    found: touchingWork(workspaceRoot, work, recordFile, tip).map(
      (commit) => commit.short,
    ),
  };
}

/**
 * The commits Kibi may name as the work under `tip`: made in this checkout on
 * the branch's own line since the record, the ones it names and the ones that
 * touch its file. `unclear` says commits may carry the work and none can be
 * told to.
 */
export function workCommits(
  workspaceRoot: string,
  work: RolledWork,
  recordFile: string,
  tip = "HEAD",
): { named: string[]; found: string[]; unclear: boolean } {
  const recordedHead = revision(work.recordedHead);
  const mine = madeHere(workspaceRoot);
  // With no starting point the branch holds, there is no commit to name.
  const since =
    // rationale: Git finds no commit named undefined.
    // Stryker disable next-line ConditionalExpression
    recordedHead !== undefined && isAncestor(workspaceRoot, recordedHead, tip)
      ? lineSinceRecorded(workspaceRoot, recordedHead, tip)
          .map((commit) => commit.full)
          .filter((full) => mine.has(full))
      : // rationale: a made-up commit is nobody's and is filtered out below.
        // Stryker disable next-line ArrayDeclaration
        [];
  const theirs = borrowed(
    workspaceRoot,
    since,
    recordedHead as string,
    tip,
    mine,
  );
  const own = new Set(since.filter((full) => !theirs.has(full)));
  const named = work.rollback.filter(
    (entry) =>
      neverWork(workspaceRoot, entry, work.behaviourCommit) === undefined &&
      own.has(fullCommit(workspaceRoot, entry) as string),
  );
  const touching = touchingWork(workspaceRoot, work, recordFile, tip);
  const found = touching
    .filter((commit) => own.has(commit.full))
    .map((commit) => commit.short);
  // A starting point the line no longer holds was rewritten away.
  const unclear =
    named.length === 0 &&
    found.length === 0 &&
    (work.rollback.length > 0 ||
      touching.length > 0 ||
      (recordedHead !== undefined &&
        !isAncestor(workspaceRoot, recordedHead, tip)));
  return { named, found, unclear };
}

/** True when every commit of the work has been reverted under one of `refs`. */
export function workReverted(
  workspaceRoot: string,
  work: Readonly<{ named: readonly string[]; found: readonly string[] }>,
  refs: readonly string[],
): boolean {
  const commits = work.named.length > 0 ? work.named : work.found;
  return (
    commits.length > 0 &&
    commits.every((commit) => {
      const full = fullCommit(workspaceRoot, commit);
      // rationale: no revert names a commit that is not there.
      // Stryker disable next-line ConditionalExpression
      if (full === undefined) return false;
      return Boolean(
        git(workspaceRoot, [
          "log",
          "-1",
          "--format=%H",
          `--grep=This reverts commit ${full}`,
          "--end-of-options",
          ...refs,
        ]),
      );
    })
  );
}

/** A path as one shell word. */
function shellWord(file: string): string {
  return /^[\w./@-]+$/.test(file) ? file : `'${file.replaceAll("'", "'\\''")}'`;
}

/** The paths a rename in `git diff`'s answer joins to `file`: old, then new. */
function renameIn(
  diff: string | undefined,
  file: string,
): string[] | undefined {
  const fields = String(diff).split("\0");
  // A status, then its path, or both paths of a rename; a NUL ends the last.
  // rationale: the empty field after the last NUL is no rename.
  // Stryker disable next-line EqualityOperator
  while (fields.length > 1) {
    const renamed = (fields.shift() as string).startsWith("R");
    const paths = fields.splice(0, renamed ? 2 : 1);
    if (renamed && paths.includes(file)) return paths;
  }
  return undefined;
}

const RENAMES = [
  "diff",
  "--name-status",
  "-M",
  "-z",
  "--relative",
  "HEAD",
] as const;

/**
 * The rename of `file` that the work tree holds and the index does not, as
 * after a plain `mv`. Git pairs the two only once the new file is known to it,
 * so it is told in a copy of the index, which is thrown away.
 */
function unstagedRename(
  workspaceRoot: string,
  file: string,
): string[] | undefined {
  const index = String(
    git(workspaceRoot, ["rev-parse", "--git-path", "index"]),
  ).trim();
  const source = path.resolve(workspaceRoot, index);
  // No index to copy: nothing was ever staged or committed.
  if (!existsSync(source)) return undefined;
  const scratch = mkdtempSync(path.join(tmpdir(), "kibi-index-"));
  try {
    const copy = path.join(scratch, "index");
    copyFileSync(source, copy);
    const env = { ...process.env, GIT_INDEX_FILE: copy };
    git(
      workspaceRoot,
      ["add", "--intent-to-add", "--ignore-removal", "--", "."],
      { env },
    );
    return renameIn(git(workspaceRoot, RENAMES, { env }), file);
  } finally {
    rmSync(scratch, { recursive: true });
  }
}

/** The blobs that hold `snapshot`: itself, and as a commit of `file` would. */
function snapshotBlobs(
  workspaceRoot: string,
  file: string,
  snapshot: string,
): Set<string> {
  const text = String(git(workspaceRoot, ["cat-file", "blob", snapshot]));
  const clean = git(
    workspaceRoot,
    ["hash-object", `--path=${file}`, "--stdin"],
    {
      input: text,
    },
  )?.trim();
  return new Set([snapshot, clean ?? snapshot]);
}

/** The lines of `text` that hold a word, each with how often it is there. */
function lineCounts(text: string | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of String(text).split("\n"))
    if (/[\p{L}\p{N}]/u.test(line))
      counts.set(line.trim(), (counts.get(line.trim()) ?? 0) + 1);
  return counts;
}

/**
 * The lines of blob `from` that blob `to` changes, each span as first and last;
 * an insertion spans the lines on both its sides.
 */
function changedSpans(
  workspaceRoot: string,
  from: string,
  to: string,
): [number, number][] {
  const patch = String(
    git(workspaceRoot, [
      "diff",
      "-U0",
      "--no-ext-diff",
      "--no-textconv",
      "--no-color",
      from,
      to,
    ]),
  );
  return [...patch.matchAll(/^@@ -(\d+)(?:,(\d+))? /gm)].map((hunk) => {
    const first = Number(hunk[1]);
    const count = Number(hunk[2] ?? 1);
    return [first, count === 0 ? first + 1 : first + count - 1];
  });
}

/**
 * True when nothing the kept copy changed since the record's start is still in
 * `file`, in `tip`, the index or the work tree: each holds the start's lines
 * wherever the copy changed them, and no line the copy added more often than
 * the start did. False where that cannot be told.
 */
export function copyReversed(
  workspaceRoot: string,
  work: RolledWork,
  tip = "HEAD",
): boolean {
  const { sourceFile: file } = work;
  const start = revision(work.recordedHead);
  const snapshot = revision(work.snapshotBlob);
  if (file === undefined || start === undefined) return false;
  // rationale: Git holds no blob named undefined.
  // Stryker disable next-line ConditionalExpression
  if (snapshot === undefined) return false;
  const text = git(workspaceRoot, ["cat-file", "blob", snapshot]);
  if (text === undefined) return false;
  const blob = (args: readonly string[], input?: string) =>
    git(workspaceRoot, args, { input })?.trim();
  const at = (name: string) =>
    blob(["rev-parse", "--verify", "--quiet", "--end-of-options", name]);
  const before = at(`${start}:./${file}`);
  const now = [
    at(`${tip}:./${file}`),
    at(`:./${file}`),
    existsSync(path.resolve(workspaceRoot, file))
      ? blob(["hash-object", "-w", "--", file])
      : undefined,
  ];
  // A file the start did not have held nothing but the work.
  if (before === undefined) return now.every((each) => each === undefined);
  const copy = blob(
    ["hash-object", "-w", `--path=${file}`, "--stdin"],
    text,
  ) as string;
  const lines = (id: string) =>
    lineCounts(git(workspaceRoot, ["cat-file", "blob", id]));
  const started = lines(before);
  const added = [...lines(copy)].filter(
    ([line, count]) => count > (started.get(line) ?? 0),
  );
  const changed = changedSpans(workspaceRoot, before, copy);
  return now.every((each) => {
    // rationale: a missing file shows no span, which is refused below.
    // Stryker disable next-line ConditionalExpression
    if (each === undefined) return false;
    if (each === before) return true;
    const since = changedSpans(workspaceRoot, before, each);
    // Two blobs that differ with no span to show are not text.
    if (changed.length === 0 || since.length === 0) return false;
    const there = lines(each);
    return (
      changed.every(([first, last]) =>
        since.every(([from, to]) => to < first || from > last),
      ) &&
      added.every(
        ([line]) => (there.get(line) ?? 0) <= (started.get(line) ?? 0),
      )
    );
  });
}

/**
 * How to put `file` back as `snapshot` holds it, the blob of the file when the
 * assumption was recorded; undefined when the repository no longer has it.
 */
function restoreSnapshot(
  workspaceRoot: string,
  file: string,
  snapshot: string,
  renamedTo: string | undefined,
  staged: boolean,
): string | undefined {
  if (
    git(workspaceRoot, ["cat-file", "-e", `${snapshot}^{blob}`]) === undefined
  )
    return undefined;
  const now = git(workspaceRoot, [
    "hash-object",
    "--no-filters",
    "--",
    file,
  ])?.trim();
  if (now === snapshot && renamedTo === undefined) return asRecorded(file);
  const aside =
    renamedTo === undefined ? "" : `, and delete ${renamedTo}, its new name`;
  const unstage = staged
    ? `, then unstage it with git restore --staged -- ${[file, ...(renamedTo === undefined ? [] : [renamedTo])].map(shellWord).join(" ")}`
    : "";
  return `put ${file} back as it was when the assumption was recorded with git cat-file blob ${snapshot} > ${shellWord(file)}${aside}${unstage} (it drops what changed in that file since; what it already held then stays)`;
}

/** What there is to say of a file that still holds its snapshot. */
function asRecorded(file: string): string {
  return `${file} is as it was when the assumption was recorded, which is all Kibi kept: take out by hand anything of the work that was already in it`;
}

/**
 * How to undo commits of the work to a file with a snapshot: reverting them
 * would also take what the file held before them, so the file is put back and
 * committed. Commits that leave the file alone are reverted.
 */
function undoFromSnapshot(
  workspaceRoot: string,
  file: string,
  snapshot: string,
  commits: readonly string[],
): string | undefined {
  const prefix = String(
    git(workspaceRoot, ["rev-parse", "--show-prefix"]),
  ).trim();
  const changed = commits.map((commit) => ({
    commit,
    files: written(workspaceRoot, commit).map((change) => change.file),
  }));
  const touching = changed.filter(({ files }) =>
    files.includes(`${prefix}${file}`),
  );
  if (touching.length === 0) return undefined;
  const named = touching.map(({ commit }) => commit).join(" ");
  const also = [
    ...new Set(
      touching
        .flatMap(({ files }) => files)
        .filter((each) => each !== `${prefix}${file}`),
    ),
  ];
  const elsewhere =
    also.length === 0
      ? ""
      : `; ${named} also changed ${also.join(", ")}: take that out by hand`;
  const rest = changed
    .filter((each) => !touching.includes(each))
    .map(({ commit }) => commit);
  const first = rest.length === 0 ? "" : `git revert ${rest.join(" ")}, then `;
  const keep = `do not git revert ${named}: that would also remove what ${file} held before`;
  if (
    git(workspaceRoot, ["cat-file", "-e", `${snapshot}^{blob}`]) === undefined
  )
    return `${first}take the work out of ${file} by hand (Kibi's copy from when the assumption was recorded is gone; ${keep})${elsewhere}`;
  const now = git(workspaceRoot, [
    "hash-object",
    "--no-filters",
    "--",
    file,
  ])?.trim();
  const head = git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `HEAD:./${file}`,
  ])?.trim();
  const committed = snapshotBlobs(workspaceRoot, file, snapshot);
  if (now === snapshot && committed.has(head as string))
    return `${first}${asRecorded(file)} (${keep})${elsewhere}`;
  return `${first}put ${file} back as it was when the assumption was recorded with git cat-file blob ${snapshot} > ${shellWord(file)}, then commit it (${keep})${elsewhere}`;
}

/** How to drop what no commit holds yet of `file`; undefined when nothing. */
function dropUncommitted(
  workspaceRoot: string,
  file: string,
  status: string,
  snapshot: string | undefined,
): string | undefined {
  const staged = renameIn(
    git(workspaceRoot, [
      ...RENAMES.slice(0, 1),
      "--cached",
      ...RENAMES.slice(1),
    ]),
    file,
  );
  const renamed =
    staged ??
    // rationale: only a path with those characters would match further in.
    // Stryker disable next-line Regex
    (/^(\?\?| D)/.test(status)
      ? unstagedRename(workspaceRoot, file)
      : undefined);
  // rationale: Git holds no blob named undefined.
  // Stryker disable next-line ConditionalExpression
  if (snapshot !== undefined) {
    const from = renamed?.[0];
    const kept = restoreSnapshot(
      workspaceRoot,
      from ?? file,
      snapshot,
      renamed?.[1],
      // rationale: a staged rename also shows as staged in the status.
      // Stryker disable next-line ConditionalExpression
      staged !== undefined || /^[MADR]/.test(status),
    );
    if (kept !== undefined) return kept;
  }
  if (staged !== undefined)
    return `undo the staged rename of ${staged[0]} to ${staged[1]} with git restore --source=HEAD --staged --worktree -- ${staged.map(shellWord).join(" ")} (it drops every uncommitted change to those files)`;
  if (renamed !== undefined) {
    const [from, to] = renamed as [string, string];
    return `undo the rename of ${from} to ${to}: bring ${from} back with git restore --source=HEAD --staged --worktree -- ${shellWord(from)} and delete ${to} with rm -- ${shellWord(to)} (it drops every uncommitted change to those files)`;
  }
  if (status === "") return undefined;
  if (git(workspaceRoot, ["cat-file", "-e", `HEAD:./${file}`]) !== undefined)
    return `discard the uncommitted changes to ${file} with git restore --source=HEAD --staged --worktree -- ${shellWord(file)} (it drops every uncommitted change to that file)`;
  return status.startsWith("??")
    ? `delete ${file}, which no commit holds yet`
    : `remove ${file}, which no commit holds yet, with git rm -f -- ${shellWord(file)}`;
}

/**
 * What to run to undo the work: a revert of its commits, newest first, and
 * the way to drop what no commit holds yet of its file. With `unclear`, say
 * that the commits of the work cannot be told instead of naming any.
 */
export function undoWork(
  workspaceRoot: string,
  sourceFile: string | undefined,
  commits: readonly string[],
  unclear = false,
  snapshotBlob?: string,
): string {
  // Newest first, so each revert applies over the one before.
  const ordered = [...commits].sort((left, right) =>
    isAncestor(workspaceRoot, left, right) ? 1 : -1,
  );
  const revert =
    ordered.length === 0 ? undefined : `git revert ${ordered.join(" ")}`;
  const untold =
    "Kibi cannot tell which commits are the work, so it names none";
  const unknown = revert ?? (unclear ? untold : "undo the uncommitted edit");
  if (sourceFile === undefined) return unknown;
  const status = git(workspaceRoot, [
    "status",
    "--porcelain",
    "--",
    sourceFile,
  ]);
  if (status === undefined) return unknown;
  const snapshot = revision(snapshotBlob);
  if (snapshot !== undefined) {
    const restored = undoFromSnapshot(
      workspaceRoot,
      sourceFile,
      snapshot,
      ordered,
    );
    if (restored !== undefined) return restored;
  }
  const uncommitted = dropUncommitted(
    workspaceRoot,
    sourceFile,
    status,
    snapshot,
  );
  if (revert !== undefined)
    return uncommitted === undefined
      ? revert
      : `${uncommitted}, then ${revert}`;
  if (unclear)
    return uncommitted === undefined ? untold : `${uncommitted}; ${untold}`;
  return (
    uncommitted ??
    `nothing to undo since the assumption was recorded: ${sourceFile} has no change`
  );
}
