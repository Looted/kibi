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
 * Reading a repository from its own files, for a machine without a Git
 * executable: where its directories are, which branch is checked out and what
 * is tracked. Every answer is either certain or refused with the reason; a
 * guess would record knowledge on the wrong branch.
 */

import { lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import * as path from "node:path";
import { gitAvailable } from "./git-executable.js";
import { GitIndexUnreadable, parseGitIndex } from "./git-index.js";
import { findRepositoryMarker } from "./version-control.js";

/** The repository cannot be read for certain; the message says why. */
export class RepositoryUnreadable extends Error {
  override name = "RepositoryUnreadable";
}

export interface RepositoryFiles {
  /** The folder that holds the `.git` entry. */
  readonly worktreeRoot: string;
  /** The Git directory of this checkout: HEAD, index, rebase state. */
  readonly gitDir: string;
  /** The directory shared with other checkouts: config, objects, refs. */
  readonly commonDir: string;
  /** Object id size of the repository. */
  readonly hashBytes: 20 | 32;
}

/** Variables that point Git somewhere the `.git` entry does not say. */
const REDIRECTING_VARIABLES = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
] as const;

/**
 * Whether this folder belongs to a repository and no Git executable can be
 * found: the state in which Kibi reads the repository's files itself.
 */
export function gitMissingIn(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return findRepositoryMarker(workspaceRoot, env) !== null && !gitAvailable();
}

function fail(reason: string): never {
  throw new RepositoryUnreadable(reason);
}

function detail(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The file's text, or undefined when there is no such file. */
function readOptional(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    return fail(`${file} cannot be read (${detail(error)})`);
  }
}

function read(file: string): string {
  return readOptional(file) ?? fail(`${file} is missing`);
}

function isDirectory(directory: string): boolean {
  let found = false;
  try {
    found = statSync(directory).isDirectory();
  } catch {
    // Nothing there to be a directory.
  }
  return found;
}

function realpath(file: string): string {
  try {
    return realpathSync(file);
  } catch (error) {
    return fail(`${file} cannot be resolved (${detail(error)})`);
  }
}

/** The single line a `.git` or link file holds. */
function singleLine(file: string): string {
  const match = /^([^\r\n]+)(?:\r?\n)*$/.exec(read(file));
  return match?.[1] ?? fail(`${file} is malformed`);
}

/** A boolean as Git's config spells it. */
function configBoolean(value: string, key: string): boolean {
  const lower = value.toLowerCase();
  if (["true", "yes", "on", "1"].includes(lower)) return true;
  if (["false", "no", "off", "0", ""].includes(lower)) return false;
  return fail(`the repository config has an unreadable value for ${key}`);
}

/**
 * The `core.*` and `extensions.*` values of a config file, keys lowercased.
 * Git reads the ones used here from the repository's own files only, never
 * through an include.
 */
export function readConfigValues(text: string): Map<string, string> {
  const values = new Map<string, string>();
  let section: string | undefined;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    const header = /^\[\s*([^\]\s"]+)\s*("(?:[^"\\]|\\.)*")?\s*\]/.exec(line);
    if (header) {
      // A subsection (`[remote "origin"]`) holds none of the keys read here.
      section = header[2] ? undefined : (header[1] as string).toLowerCase();
      line = line.slice(header[0].length).trim();
    }
    if (section !== "core" && section !== "extensions") continue;
    const entry = /^([A-Za-z][A-Za-z0-9-]*)\s*(=\s*(.*))?$/.exec(line);
    if (!entry) continue;
    let value = "";
    let quoted = false;
    // A key without `=` means true.
    const source = entry[2] === undefined ? "true" : (entry[3] as string);
    for (let at = 0; at < source.length; at += 1) {
      const character = source[at] as string;
      if (character === '"') quoted = !quoted;
      else if (character === "\\" && at + 1 < source.length)
        value += source[++at];
      else if (!quoted && (character === "#" || character === ";")) break;
      else value += character;
    }
    values.set(
      `${section}.${(entry[1] as string).toLowerCase()}`,
      value.trim(),
    );
  }
  return values;
}

/** The values of a config file of the repository; none when it is absent. */
function configFile(file: string): Map<string, string> {
  const text = readOptional(file);
  return text === undefined ? new Map() : readConfigValues(text);
}

/**
 * The directories of the repository this folder belongs to, read from its
 * `.git` entry: a `.git` directory, or a `.git` file naming the directory of a
 * linked worktree, a submodule or a separate Git directory.
 */
export function locateRepository(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): RepositoryFiles {
  for (const variable of REDIRECTING_VARIABLES)
    if (env[variable] !== undefined)
      fail(
        `${variable} is set, so the .git entry does not say which repository Git would use`,
      );
  const marker =
    findRepositoryMarker(workspaceRoot, env) ??
    fail(`no .git entry is at or above ${workspaceRoot}`);
  const worktreeRoot = path.dirname(marker);
  let gitDir = marker;
  if (!isDirectory(marker)) {
    const link = /^gitdir: (.+)$/.exec(singleLine(marker))?.[1];
    gitDir = path.resolve(
      worktreeRoot,
      link ?? fail(`${marker} is malformed: it has no gitdir line`),
    );
    if (!isDirectory(gitDir))
      fail(`${marker} names ${gitDir}, which is not a directory`);
  }

  let commonDir = gitDir;
  const common = readOptional(path.join(gitDir, "commondir"));
  const linked = common !== undefined;
  if (linked) {
    commonDir = path.resolve(gitDir, common.trim());
    // Git records the worktree on both sides; a `.git` file alone must not
    // borrow another repository's branch.
    const back = path.resolve(gitDir, singleLine(path.join(gitDir, "gitdir")));
    if (realpath(back) !== realpath(marker))
      fail(`${gitDir} belongs to another worktree than ${marker}`);
  }
  if (!isDirectory(path.join(commonDir, "objects")))
    fail(`${commonDir} is not a Git directory: it has no objects folder`);

  const config = configFile(path.join(commonDir, "config"));
  const refStorage = config.get("extensions.refstorage");
  if (refStorage !== undefined && refStorage.toLowerCase() !== "files")
    fail(
      `the repository stores its refs in the ${refStorage} format, which only Git can read`,
    );
  // A linked worktree has a working tree whatever the shared config says of
  // the main checkout; its own settings are in config.worktree.
  const own = new Map(linked ? [] : config);
  if (
    configBoolean(
      config.get("extensions.worktreeconfig") ?? "",
      "extensions.worktreeConfig",
    )
  )
    for (const [key, value] of configFile(path.join(gitDir, "config.worktree")))
      own.set(key, value);
  if (configBoolean(own.get("core.bare") ?? "", "core.bare"))
    fail("the repository is bare: it has no working tree");
  const workTree = own.get("core.worktree");
  if (
    workTree !== undefined &&
    realpath(path.resolve(gitDir, workTree)) !== realpath(worktreeRoot)
  )
    fail("core.worktree puts the working tree somewhere else");

  const format = config.get("extensions.objectformat")?.toLowerCase() ?? "sha1";
  if (format !== "sha1" && format !== "sha256")
    fail(`the repository uses the unknown object format ${format}`);
  return {
    worktreeRoot,
    gitDir,
    commonDir,
    hashBytes: format === "sha256" ? 32 : 20,
  };
}

/** The checked-out branch, refused on a detached HEAD or during a rebase. */
export function readHeadBranch(repository: RepositoryFiles): string {
  const { gitDir } = repository;
  for (const state of ["rebase-merge", "rebase-apply"])
    if (isDirectory(path.join(gitDir, state)))
      fail("a rebase is in progress, so no branch is checked out for certain");
  const head = path.join(gitDir, "HEAD");
  let symbolicLink = false;
  try {
    symbolicLink = lstatSync(head).isSymbolicLink();
  } catch {
    // A missing HEAD is reported by the read below.
  }
  if (symbolicLink) fail(`${head} is a symbolic link`);
  const line = singleLine(head);
  if (/^[0-9a-f]{40}([0-9a-f]{24})?$/.test(line))
    fail("HEAD is detached: no branch is checked out");
  const branch = /^ref: refs\/heads\/(\S+)$/.exec(line)?.[1];
  return branch ?? fail(`${head} does not name a branch`);
}

/**
 * The paths Git tracks under `workspaceRoot`, relative to it with forward
 * slashes, as `git -C <workspaceRoot> ls-files --cached` lists them.
 */
export function readTrackedPaths(
  repository: RepositoryFiles,
  workspaceRoot: string,
): string[] {
  const file = path.join(repository.gitDir, "index");
  let index: Buffer;
  try {
    index = readFileSync(file);
  } catch (error) {
    // A new repository with nothing staged has no index yet.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    return fail(`${file} cannot be read (${detail(error)})`);
  }
  let paths: string[];
  try {
    paths = parseGitIndex(index, repository.hashBytes);
  } catch (error) {
    if (!(error instanceof GitIndexUnreadable)) throw error;
    return fail(
      `the tracked files in ${file} cannot be read: ${error.message}`,
    );
  }
  const inside = path
    .relative(repository.worktreeRoot, path.resolve(workspaceRoot))
    .split(path.sep)
    .join("/");
  if (inside === "") return paths;
  const prefix = `${inside}/`;
  return paths
    .filter((tracked) => tracked.startsWith(prefix))
    .map((tracked) => tracked.slice(prefix.length));
}

/**
 * Why a folder with no `.git` entry is still part of a repository, or null: a
 * bare repository at or above it, or GIT_DIR / GIT_WORK_TREE naming one.
 */
export function repositoryWithoutMarker(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  for (const variable of ["GIT_DIR", "GIT_WORK_TREE"] as const)
    if (env[variable] !== undefined) return `${variable} is set`;
  let current = path.resolve(workspaceRoot);
  for (;;) {
    let head: string | undefined;
    try {
      head = readFileSync(path.join(current, "HEAD"), "utf8");
    } catch {
      // Not a Git directory.
    }
    if (
      head?.startsWith("ref: refs/") &&
      isDirectory(path.join(current, "objects")) &&
      isDirectory(path.join(current, "refs"))
    )
      return `${current} is a bare repository: it has no working tree`;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}
