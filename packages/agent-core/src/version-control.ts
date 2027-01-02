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
 * What every Kibi surface (CLI, MCP server, host hooks) says about a
 * workspace that is not inside a Git repository, and the one rule for
 * finding a repository marker. Kibi works there on one knowledge store; the
 * texts below say what is off and how to turn it on, so an agent can act on
 * them with nobody present.
 */

import { lstatSync, readFileSync, realpathSync } from "node:fs";
import * as path from "node:path";

/** Why a workspace has no Git repository. */
export type NoGitReason = "not_a_repository" | "git_unavailable";

/**
 * Directories Git itself never searches past (GIT_CEILING_DIRECTORIES, a
 * path-delimited list). Empty entries are ignored, as Git does.
 */
function ceilingDirectories(env: NodeJS.ProcessEnv): Set<string> {
  return new Set(
    (env.GIT_CEILING_DIRECTORIES ?? "")
      .split(path.delimiter)
      .filter((entry) => entry.length > 0)
      .map((entry) => path.resolve(entry)),
  );
}

/**
 * The nearest `.git` entry (file, directory or symlink) at or above `start`,
 * or null. The walk stops below a ceiling directory, as Git's own discovery
 * does, so a workspace Git treats as outside any repository is not reported
 * as holding one. An entry that cannot even be inspected (EACCES, ELOOP)
 * counts as present: callers must then refuse instead of guessing.
 */
export function findRepositoryMarker(
  start: string,
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const ceilings = ceilingDirectories(env);
  let current = path.resolve(start);
  for (;;) {
    const entry = path.join(current, ".git");
    try {
      lstatSync(entry);
      return entry;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") return entry;
    }
    const parent = path.dirname(current);
    if (parent === current || ceilings.has(parent)) return null;
    current = parent;
  }
}

/**
 * The main checkout of the linked worktree whose `.git` file is `marker`, or
 * null for any other marker. Git records the worktree in its own directory
 * too, and both records must agree: a `.git` file alone must not point Kibi
 * at another project's code.
 */
export function mainCheckoutOfWorktree(marker: string): string | null {
  try {
    // A marker without this line throws, as an unreadable one does.
    const [, link] = /^gitdir: (.+)/m.exec(
      String(readFileSync(marker)),
    ) as unknown as [string, string];
    const gitDir = path.resolve(path.dirname(marker), link);
    const read = (name: string) =>
      path.resolve(
        gitDir,
        String(readFileSync(path.join(gitDir, name))).trim(),
      );
    if (realpathSync(read("gitdir")) !== realpathSync(marker)) return null;
    const commonDir = read("commondir");
    // A bare repository has no checkout to read from.
    return path.basename(commonDir) === ".git" ? path.dirname(commonDir) : null;
  } catch {
    // A directory, a submodule's `.git` file or a broken link: no worktree.
    return null;
  }
}

/** The Git features that are off in a workspace without a repository. */
export const NO_GIT_UNAVAILABLE_FEATURES = [
  "commit_gate",
  "git_hooks",
  "impact_review",
  "check_diff",
  "branch_stores",
  "merge_driver",
  "branch_gc",
] as const;

/**
 * The advisory for a workspace without Git. `kibiBranch` is the KIBI_BRANCH
 * value when one names the store.
 */
export function noGitAdvisory(
  reason: NoGitReason,
  kibiBranch?: string,
): string {
  const opening =
    reason === "git_unavailable"
      ? "Git is not installed (or not on PATH) and this directory has no repository: Kibi is working without version control."
      : "No Git repository: Kibi is working without version control in this directory.";
  const recommendation =
    reason === "git_unavailable"
      ? "Recommended: install Git, run `git init`, then `kibi init`; the knowledge recorded here carries over."
      : "Recommended: run `git init`, then `kibi init`; the knowledge recorded here carries over.";
  const sentences = [
    opening,
    "Search, query, record, upsert, check and sync work on one knowledge store.",
    "Off until there is a repository: the commit gate (`kibi check --staged`), Git hooks, impact review and per-branch knowledge.",
    recommendation,
    "Until then, finish a change with `kibi check`.",
  ];
  if (kibiBranch !== undefined)
    sentences.push(
      `KIBI_BRANCH=${kibiBranch} selects this store only in processes that set it; unset it to use this directory's own store.`,
    );
  return sentences.join(" ");
}

/** The notice of a first Kibi call after `git init` adopted the knowledge. */
export function noGitAdoptionNotice(branch: string, files: number): string {
  return `Git repository found: the knowledge recorded without Git now belongs to branch '${branch}' (${files} ${files === 1 ? "file" : "files"}). Run \`kibi init\` to install the Git hooks and refresh the agent instructions, then commit .kb/.`;
}

/**
 * Every check that reads Git objects or history, which Kibi cannot do from a
 * repository's files alone. While no Git executable can be found each one is
 * reported by name as not checked, never as passed.
 */
export const GIT_MISSING_NOT_CHECKED = [
  {
    check: "commit_gate",
    description:
      "the staged commit check (kibi check --staged), firm-requirement edit receipts and the changed-files check",
  },
  {
    check: "impact_review",
    description: "impact of staged or working-tree changes, and sign-off",
  },
  {
    check: "code_drift",
    description:
      "requirements whose linked code changed after they were recorded",
  },
  {
    check: "unapproved_requirements",
    description:
      "requirements an agent added or weakened on this branch that a person has not approved",
  },
  {
    check: "level_guard",
    description:
      "a lowered Kibi level or evidence floor compared with the last commit",
  },
  {
    check: "proof_freshness",
    description:
      "whether proof receipts still match the code (the proof snapshot)",
  },
  {
    check: "receipt_history",
    description: "committed proof receipts that were since rewritten",
  },
  {
    check: "new_requirement_inventory",
    description:
      "the proposition inventory demanded of requirements that are new since the last commit",
  },
  {
    check: "renames_and_history",
    description:
      "symbol links of renamed files, and the commit order of superseded records",
  },
  {
    check: "git_hooks",
    description: "whether Kibi's Git hooks are installed",
  },
] as const;

/** The names of the skipped checks, for a one-line statement. */
export function notCheckedNames(): string {
  return GIT_MISSING_NOT_CHECKED.map((entry) => entry.check).join(", ");
}

/** The line a text answer prints beside its verdict. */
export function notCheckedLine(): string {
  return `NOT CHECKED, because Git is missing (never passed): ${notCheckedNames()}.`;
}

/**
 * The warning for a repository whose Git executable cannot be found, written
 * for the agent: what Kibi did, how to fix it and what stays unchecked.
 */
export function gitMissingAdvisory(branch: string): string {
  return [
    `Git is missing: no git executable is on PATH or in the usual install folders. Kibi read branch '${branch}' from the repository's own files and keeps recording to it.`,
    "Fix it now. If Git is installed somewhere else, add its folder to PATH and restart this session. If it is not installed, ask the person once whether to install it and, if they agree, install it yourself where no password or window is needed (Windows: `winget install --id Git.Git -e`; macOS with Homebrew: `brew install git`), and otherwise ask them to (macOS: `xcode-select --install`; Linux: the system's package manager). Kibi finds a Git installed in a usual folder without a restart.",
    `Until then these checks are NOT CHECKED, so never report them as passed or clean: ${notCheckedNames()}.`,
  ].join(" ");
}

/**
 * The refusal of a write where Git cannot be found and the repository's files
 * do not settle the branch or the tracked files: what is unclear. The caller
 * adds the fix.
 */
export function gitMissingRefusal(reason: string): string {
  return `Git is missing (no git executable is on PATH or in the usual install folders), and Kibi cannot work from the repository's files here: ${reason}. It refuses rather than record knowledge on the wrong branch.`;
}
