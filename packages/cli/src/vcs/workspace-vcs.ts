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
 * The one answer to "what is this workspace's version control?". Callers do
 * not probe Git themselves: they attach a store through the branch resolver,
 * list authored sources through the source inventory, and guard a feature
 * that reads Git with the Git boundary (git-boundary.ts).
 */

import { existsSync } from "node:fs";
import {
  type RepositoryFiles,
  RepositoryUnreadable,
  gitMissingIn,
  locateRepository,
  readHeadBranch,
  readTrackedPaths,
  repositoryWithoutMarker,
} from "@getkibi/agent-core/git-repository-files";
import {
  type NoGitReason,
  gitMissingRefusal,
} from "@getkibi/agent-core/version-control";
import {
  GitListingFailure,
  INSTALL_GIT_HINT,
  OperationError,
  failureReason,
} from "../cli-errors.js";
import {
  type GitRepositoryContext,
  resolveGitRepository,
} from "../utils/git-repository-context.js";

export type { NoGitReason } from "@getkibi/agent-core/version-control";

/** Why a workspace that has, or may have, a repository cannot be attached. */
export type VcsUnresolvedCode =
  /** A `.git` entry exists, and Git cannot run. */
  | "GIT_NOT_AVAILABLE"
  /** Git refused the repository: ownership, permissions, a timeout. */
  | "GIT_REPOSITORY_UNREADABLE"
  /** A bare repository, and anything else. */
  | "BRANCH_UNRESOLVED";

export type GitVcs = {
  readonly kind: "git";
  readonly repository: GitRepositoryContext;
};

/**
 * A repository whose Git executable cannot be found, read from its own files
 * with the branch known for certain.
 */
export type GitMissingVcs = {
  readonly kind: "git_missing";
  readonly branch: string;
  readonly repository: RepositoryFiles;
};

export type WorkspaceVcs =
  | GitVcs
  | GitMissingVcs
  | { readonly kind: "none"; readonly reason: NoGitReason }
  | {
      readonly kind: "unresolved";
      readonly code: VcsUnresolvedCode;
      readonly reason: string;
    };

const GIT_MISSING_WITH_MARKER = /^Git could not be run, but /;

/**
 * Classify the workspace. Only Git's own absence answer (or a missing Git),
 * with no `.git` entry at or above the root, is "none": a repository Git
 * cannot read never becomes a workspace without Git. Not cached, so a
 * long-lived server notices a later `git init`.
 */
export function probeWorkspaceVcs(workspaceRoot: string): WorkspaceVcs {
  // Git cannot run in a directory that does not exist, which would read as
  // "Git is not installed": a mistyped workspace must not get a store.
  if (!existsSync(workspaceRoot)) {
    return {
      kind: "unresolved",
      code: "BRANCH_UNRESOLVED",
      reason: `The workspace directory ${workspaceRoot} does not exist.`,
    };
  }
  const resolution = resolveGitRepository(workspaceRoot);
  switch (resolution.status) {
    case "ok":
      return { kind: "git", repository: resolution.context };
    case "not-a-repository":
      return { kind: "none", reason: "not_a_repository" };
    case "git-unavailable": {
      // A bare repository and GIT_DIR leave no `.git` entry to find.
      const repository = repositoryWithoutMarker(workspaceRoot);
      return repository === null
        ? { kind: "none", reason: "git_unavailable" }
        : gitMissingUnresolved(repository);
    }
    case "git-refused":
      if (resolution.gitMissing === true) return readWithoutGit(workspaceRoot);
      return {
        kind: "unresolved",
        code: GIT_MISSING_WITH_MARKER.test(resolution.reason)
          ? "GIT_NOT_AVAILABLE"
          : "GIT_REPOSITORY_UNREADABLE",
        reason: resolution.reason,
      };
    default:
      return {
        kind: "unresolved",
        code: "BRANCH_UNRESOLVED",
        reason: resolution.reason,
      };
  }
}

function gitMissingUnresolved(reason: string): WorkspaceVcs {
  return {
    kind: "unresolved",
    code: "GIT_NOT_AVAILABLE",
    reason: gitMissingRefusal(reason),
  };
}

/**
 * What the repository's own files say. Refused unless the branch and the
 * tracked files are both certain: a store compiled from a wrong file list is
 * as split from its branch as one under a wrong name.
 */
function readWithoutGit(workspaceRoot: string): WorkspaceVcs {
  try {
    const repository = locateRepository(workspaceRoot);
    const branch = readHeadBranch(repository);
    readTrackedPaths(repository, workspaceRoot);
    return { kind: "git_missing", branch, repository };
  } catch (error) {
    if (!(error instanceof RepositoryUnreadable)) throw error;
    return gitMissingUnresolved(error.message);
  }
}

/**
 * The paths Git tracks under `workspaceRoot`, read from the index, when no
 * Git executable can be found; null in every other workspace. A listing needs
 * no branch, so it also answers where KIBI_BRANCH names the store.
 */
export function trackedWithoutGit(
  workspaceRoot: string,
): ReadonlySet<string> | null {
  if (!gitMissingIn(workspaceRoot)) return null;
  try {
    return new Set(
      readTrackedPaths(locateRepository(workspaceRoot), workspaceRoot),
    );
  } catch (error) {
    if (!(error instanceof RepositoryUnreadable)) throw error;
    throw new OperationError(
      "GIT_NOT_AVAILABLE",
      `${gitMissingRefusal(error.message)} ${INSTALL_GIT_HINT}`,
      false,
    );
  }
}

/** A Kibi feature that reads Git and has nothing to work on without it. */
export type GitFeature =
  | "commit_gate"
  | "generated_check"
  | "check_diff"
  | "git_hooks"
  | "impact_review"
  | "change_signoff"
  | "branch_stores"
  | "branch_gc"
  | "proof_replay";

type GitFeatureRefusal = {
  /** What the feature reads from Git, completing "it ...". */
  readonly reads: string;
  /** What to run instead without Git, or null when nothing stands in. */
  readonly alternative: string | null;
};

const GIT_FEATURES: Readonly<Record<GitFeature, GitFeatureRefusal>> = {
  commit_gate: {
    reads: "checks the staged snapshot of a commit",
    alternative:
      "Run `kibi check` to check the knowledge base as it is on disk.",
  },
  generated_check: {
    reads: "compares generated manifests with the staged snapshot",
    alternative:
      "Run `kibi sync` to regenerate them and `kibi check` to check the knowledge base.",
  },
  check_diff: {
    reads: "compares the commits of a pull request",
    alternative: "Run `kibi check` to check the whole knowledge base.",
  },
  git_hooks: {
    reads: "installs hooks that Git runs on commit and checkout",
    alternative: "Finish each change with `kibi check` instead.",
  },
  impact_review: {
    reads: "reviews the staged snapshot or selected commits",
    alternative: "Run `kibi check` to check the knowledge base.",
  },
  change_signoff: {
    reads: "lists the requirements a Git change adds or affects",
    alternative:
      "Run `kibi signoff --questions` for the decisions waiting for the person.",
  },
  branch_stores: {
    reads: "keeps one knowledge store per Git branch",
    alternative:
      "Without Git there is one store; `kibi branch recover` rebuilds it.",
  },
  branch_gc: {
    reads: "removes the stores of branches Git no longer has",
    alternative: null,
  },
  proof_replay: {
    reads:
      "compares two revisions and runs the earlier tests on the later code",
    alternative: null,
  },
};

/** The refusal text of a Git-only feature in a workspace without Git. */
export function gitRequiredMessage(
  feature: GitFeature,
  operation: string,
): string {
  const { reads, alternative } = GIT_FEATURES[feature];
  return [
    `${operation} needs a Git repository: it ${reads}, and this directory has none.`,
    ...(alternative === null ? [] : [alternative]),
    "To turn it on, run `git init`, then `kibi init`.",
  ].join(" ");
}

/**
 * The refusal for a failed Git file listing in a workspace that is not
 * outside Git (`vcs` is its classification): Git's own reason when it refused
 * the repository, otherwise what the failed command said.
 */
export function gitListingFailure(
  vcs: WorkspaceVcs,
  error: unknown,
): OperationError {
  if (vcs.kind === "git_missing")
    return new OperationError(
      "GIT_NOT_AVAILABLE",
      `This needs Git's own file listing, and no git executable is on PATH or in the usual install folders. ${INSTALL_GIT_HINT}`,
      false,
    );
  return vcs.kind === "unresolved"
    ? new GitListingFailure(vcs.code, vcs.reason, error)
    : new GitListingFailure(
        "GIT_REPOSITORY_UNREADABLE",
        failureReason(error),
        error,
      );
}
