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
 * Work that no commit holds yet is undone in the work tree; where the commits
 * cannot be told apart, Kibi says so and names none.
 */

import { spawnSync } from "node:child_process";
import { recordedDefaultBranch } from "./code-drift.js";

/** What of a record says which commits are its own. */
export type RolledWork = Readonly<{
  rollback: readonly string[];
  behaviourCommit?: string | undefined;
  /** HEAD when the assumption was first recorded. */
  recordedHead?: string | undefined;
  sourceFile?: string | undefined;
}>;

const COMMIT_ID = /^[0-9a-f]{7,40}$/i;

function git(
  workspaceRoot: string,
  args: readonly string[],
): string | undefined {
  const result = spawnSync("git", args as string[], {
    cwd: workspaceRoot,
    encoding: "utf8",
    // rationale: only silences git's stderr.
    // Stryker disable next-line ArrayDeclaration
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 4 * 1024 * 1024,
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
    git(workspaceRoot, ["merge-base", "--is-ancestor", commit, of]) !==
    undefined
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
    isAncestor(workspaceRoot, full, behaviourCommit)
    ? `is ${behaviourCommit}, the commit whose behaviour this record is about, or older: reverting it would undo code that was there before the work`
    : undefined;
}

/**
 * The commits this checkout made itself, as HEAD's reflog tells them. A commit
 * that arrived by a fetch, a merge, a fast-forward or a rebase is not one.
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
        /^(commit|cherry-pick)( \([^)]*\))?:/.test(how as string),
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
  return madeHere(workspaceRoot).has(fullCommit(workspaceRoot, entry) as string)
    ? undefined
    : "was not made in this checkout, so Kibi cannot tell that it is this work's";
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
  const { recordedHead, sourceFile } = work;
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
  const { recordedHead } = work;
  const mine = madeHere(workspaceRoot);
  // With no starting point, `tip..tip` holds no commit.
  const since = lineSinceRecorded(workspaceRoot, recordedHead ?? tip, tip).map(
    (commit) => commit.full,
  );
  const own = new Set(since.filter((full) => mine.has(full)));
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

/** The paths a staged rename joins to `file`: the old name, then the new. */
function stagedRename(
  workspaceRoot: string,
  file: string,
): string[] | undefined {
  const fields = String(
    git(workspaceRoot, [
      "diff",
      "--cached",
      "--name-status",
      "-M",
      "-z",
      "HEAD",
    ]),
  ).split("\0");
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

/** How to drop what no commit holds yet of `file`; undefined when nothing. */
function dropUncommitted(
  workspaceRoot: string,
  file: string,
  status: string,
): string | undefined {
  const renamed = stagedRename(workspaceRoot, file);
  if (renamed !== undefined)
    return `undo the staged rename of ${renamed[0]} to ${renamed[1]} with git restore --source=HEAD --staged --worktree -- ${renamed.map(shellWord).join(" ")} (it drops every uncommitted change to those files)`;
  if (status === "") return undefined;
  if (git(workspaceRoot, ["cat-file", "-e", `HEAD:${file}`]) !== undefined)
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
  const uncommitted = dropUncommitted(workspaceRoot, sourceFile, status);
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
