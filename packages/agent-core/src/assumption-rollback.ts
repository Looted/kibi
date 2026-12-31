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
 * How the work of an assumption is undone. Only the work's own commits are
 * ever reverted: never the commit whose behaviour the record is about, its
 * ancestors, or anything already on origin's default branch. Kibi finds the
 * commits itself; work that no commit holds yet is undone in the work tree.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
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
 * Why `entry` is not a commit the work has made so far; undefined when it is.
 * Asked as the assumption is recorded: later the work may be on the default
 * branch, or reverted on a branch being merged in.
 */
function foreignCommit(
  workspaceRoot: string,
  entry: string,
  behaviourCommit: string | undefined,
): string | undefined {
  const never = neverWork(workspaceRoot, entry, behaviourCommit);
  if (never !== undefined) return never;
  if (!isAncestor(workspaceRoot, entry, "HEAD"))
    return "is not a commit of the current branch";
  const branch = recordedDefaultBranch(workspaceRoot);
  // rationale: Git finds no commit named undefined.
  // Stryker disable next-line ConditionalExpression
  return branch !== undefined && isAncestor(workspaceRoot, entry, branch)
    ? "is already on the default branch, so it is not this work's"
    : undefined;
}

/**
 * The refusal of a `rollback` an agent sent with anything but its own
 * commits; undefined when every entry is one.
 */
export function rollbackRefusal(
  workspaceRoot: string,
  rollback: unknown,
  behaviourCommit?: string,
): string | undefined {
  const given = rollback ?? [];
  if (
    !Array.isArray(given) ||
    !given.every((entry) => typeof entry === "string")
  )
    return "rollback must be a list of commit ids";
  for (const entry of given as string[]) {
    const reason = foreignCommit(workspaceRoot, entry, behaviourCommit);
    if (reason !== undefined)
      return `rollback lists only commits that carry your own work, and ${JSON.stringify(entry)} ${reason}. Send it again without rollback: Kibi works out how to undo the work itself, from your commits that touch the file or, before there are any, from the work tree`;
  }
  return undefined;
}

/**
 * The commits made since `recordedHead` that touch the record's file and are
 * not on the default branch: up to the one that committed the record at
 * `recordFile`, since the work is committed with it, else up to `tip`.
 */
function commitsSinceRecorded(
  workspaceRoot: string,
  work: RolledWork,
  recordFile: string,
  tip: string,
): string[] {
  const { recordedHead, sourceFile } = work;
  // rationale: without either, the git calls below find nothing.
  // Stryker disable next-line ConditionalExpression,LogicalOperator
  if (recordedHead === undefined || sourceFile === undefined) return [];
  if (!isAncestor(workspaceRoot, recordedHead, tip)) return [];
  const branch = recordedDefaultBranch(workspaceRoot);
  const touching = (to: string) =>
    // A failed log reads "undefined", which is no commit's three fields.
    String(
      git(workspaceRoot, [
        "log",
        "--no-merges",
        "--format=%h%x1f%H%x1f%B%x1e",
        `${recordedHead}..${to}`,
        ...(branch === undefined ? [] : [`^${branch}`]),
        "--",
        sourceFile,
      ]),
    )
      .split("\x1e")
      .map((block) => block.trim().split("\x1f"))
      .filter((fields) => fields.length === 3);
  const committed = git(workspaceRoot, [
    "log",
    "--diff-filter=A",
    "--format=%H",
    `${recordedHead}..${tip}`,
    "--",
    recordFile,
  ])
    ?.trim()
    .split("\n")
    .pop();
  const upToRecord = committed ? touching(committed) : [];
  const found = upToRecord.length > 0 ? upToRecord : touching(tip);
  // A revert of the work is not work to revert again.
  const all = touching(tip);
  const reverts = new Set(
    all
      .filter(([, , body]) =>
        /This reverts commit [0-9a-f]{40}/.test(body as string),
      )
      .map(([, full]) => full),
  );
  return found
    .filter(([, full]) => !reverts.has(full))
    .map(([short]) => short as string);
}

/**
 * The commits that carry a record's work under `tip`: the ones the record
 * names that are its own, and those Git shows were made for it since.
 */
export function workCommits(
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
    found: commitsSinceRecorded(workspaceRoot, work, recordFile, tip),
  };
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

/**
 * What to run to undo the work: a revert of its commits, newest first, and
 * the way to drop what no commit holds yet of its file.
 */
export function undoWork(
  workspaceRoot: string,
  sourceFile: string | undefined,
  commits: readonly string[],
): string {
  // Newest first, so each revert applies over the one before.
  const ordered = [...commits].sort((left, right) =>
    isAncestor(workspaceRoot, left, right) ? 1 : -1,
  );
  const revert =
    ordered.length === 0 ? undefined : `git revert ${ordered.join(" ")}`;
  const unknown = revert ?? "undo the uncommitted edit";
  if (sourceFile === undefined) return unknown;
  const status = git(workspaceRoot, [
    "status",
    "--porcelain",
    "--",
    sourceFile,
  ]);
  if (status === undefined) return unknown;
  const inHead =
    git(workspaceRoot, ["cat-file", "-e", `HEAD:${sourceFile}`]) !== undefined;
  const uncommitted =
    status === ""
      ? undefined
      : inHead
        ? `discard the uncommitted changes to ${sourceFile} with git restore --source=HEAD --staged --worktree -- ${shellWord(sourceFile)} (it drops every uncommitted change to that file)`
        : fs.existsSync(path.join(workspaceRoot, sourceFile))
          ? `delete ${sourceFile}, which no commit holds yet`
          : undefined;
  if (revert !== undefined)
    return uncommitted === undefined
      ? revert
      : `${uncommitted}, then ${revert}`;
  return uncommitted ?? `nothing to undo: ${sourceFile} has no change`;
}
