/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import {
  execFileSync as rawExecFileSync,
  execSync as rawExecSync,
} from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import * as path from "node:path";
import { gitMissingIn } from "@getkibi/agent-core/git-repository-files";
import {
  type NoGitReason,
  findRepositoryMarker,
  gitMissingAdvisory,
  gitMissingRefusal,
  noGitAdvisory,
} from "@getkibi/agent-core/version-control";
import { getBranchOverride } from "../env.js";
import { type WorkspaceVcs, probeWorkspaceVcs } from "../vcs/workspace-vcs.js";
import {
  branchStoreManifestMatches,
  branchStorePath,
  legacyBranchStorePath,
} from "./branch-store-locator.js";

export type BranchResolutionSuccess = {
  branch: string;
  /** Present when the workspace is outside any Git repository. */
  noGit?: NoGitReason;
  /**
   * Set in a repository whose Git executable cannot be found: the branch was
   * read from the repository's files, or KIBI_BRANCH named it.
   */
  gitMissing?: true;
};
export type BranchResolutionError = { error: string; code: BranchErrorCode };
export type BranchResolutionResult =
  | BranchResolutionSuccess
  | BranchResolutionError;

export function unreadableMigrationJournalError(
  journalName: string,
): BranchResolutionError {
  return {
    error: `Unreadable branch migration journal '${journalName}' blocks attachment; recover it explicitly before continuing.`,
    code: "MIGRATION_RECOVERY_REQUIRED",
  };
}

export type BranchAttachment = {
  gitBranch: string;
  kbBranch: string;
  /** The resolved compiled-store path. Never derive this path at call sites. */
  storePath: string;
  kind:
    | "exact"
    | "explicit_override"
    | "legacy_compat"
    | "detached_snapshot"
    | "no_git";
  migrationRequired: boolean;
  /**
   * Present only on a detached HEAD that no single local branch points at.
   * The attachment then serves reads from a snapshot compiled from the
   * checkout, and every write route must refuse it.
   */
  readOnly?: DetachedReadOnlyAttachment;
  /**
   * Present only when the workspace is outside any Git repository (also when
   * KIBI_BRANCH names the store). Git attachments never carry it.
   */
  noGit?: NoGitAttachment;
  /**
   * Present only in a repository whose Git executable cannot be found. The
   * store is the branch's own; checks that need Git are not run.
   */
  gitMissing?: GitMissingAttachment;
};

export type GitMissingAttachment = {
  /** The warning for the agent: what happened and how to fix it. */
  readonly notice: string;
};

export type NoGitAttachment = {
  readonly reason: NoGitReason;
  /** True when KIBI_BRANCH, not the reserved identity, names the store. */
  readonly explicitOverride: boolean;
  /** The no-Git advisory for this workspace. */
  readonly notice: string;
};

/**
 * Store identity of a workspace outside any Git repository. It is not a
 * branch and never a default branch: it is selected only from Git's own
 * answer and the absence of any `.git` entry, never from a file in .kb/, so
 * every process (CLI, engine, MCP server, host hooks) attaches the same store
 * with nothing to pass along (ADR-012 as amended).
 */
export const NO_GIT_KB_BRANCH = "kibi-internal/no-git";

/** Store identities Kibi reserves; KIBI_BRANCH cannot name them. */
const RESERVED_BRANCH_PREFIX = "kibi-internal/";

export type DetachedReadOnlyAttachment = {
  /** The checked-out commit. */
  head: string;
  /** Local branches whose tip is HEAD (zero, or two or more). */
  branchesAtHead: readonly string[];
  /** Human-readable account of the store used and the write refusal. */
  notice: string;
};

/**
 * Store identity of the read-only snapshot compiled from a detached checkout.
 * It is never a Git branch's KB: reads on a bare SHA (CI checkouts) use it so
 * no branch identity is guessed, and writes are refused while it is attached.
 */
export const DETACHED_SNAPSHOT_KB_BRANCH =
  "kibi-internal/detached-head-snapshot";

export type BranchErrorCode =
  | "ENV_OVERRIDE"
  | "DETACHED_HEAD"
  | "UNBORN_BRANCH"
  | "GIT_NOT_AVAILABLE"
  | "GIT_REPOSITORY_UNREADABLE"
  | "AMBIGUOUS_ATTACHMENT"
  | "MIGRATION_RECOVERY_REQUIRED"
  | "UNKNOWN_ERROR";

export interface BranchResolverDeps {
  execSync: typeof import("node:child_process").execSync;
  execFileSync: typeof import("node:child_process").execFileSync;
  /** Classifies a workspace whose branch Git could not report. */
  probeVcs: (workspaceRoot: string) => WorkspaceVcs;
}

function realBranchResolverDeps(): BranchResolverDeps {
  return {
    execSync: rawExecSync,
    execFileSync: rawExecFileSync,
    probeVcs: probeWorkspaceVcs,
  };
}

const defaultDeps: BranchResolverDeps = realBranchResolverDeps();

export function _setBranchResolverDepsForTests(
  deps: Partial<BranchResolverDeps>,
): void {
  const real = realBranchResolverDeps();
  defaultDeps.execSync = deps.execSync ?? real.execSync;
  defaultDeps.execFileSync = deps.execFileSync ?? real.execFileSync;
  defaultDeps.probeVcs = deps.probeVcs ?? real.probeVcs;
}

// Files to exclude when copying branch snapshots (volatile artifacts)
const VOLATILE_ARTIFACTS = new Set([
  "sync-cache.json",
  "source-analysis-cache.json",
  "freshness-memo.json",
  "store-writes",
  "branch.json",
  ".kibi-lock-owner.json",
  ".kibi-lock-takeover.json",
  "plan-apply",
  "journal.log",
  "audit.log",
  "lock",
  "lockfile",
  ".lock",
]);

// File extensions to exclude
const VOLATILE_EXTENSIONS = new Set([".lock", ".tmp", ".temp", ".pid"]);

/**
 * Check if a file should be excluded from clean snapshot copy.
 */
function isVolatileArtifact(fileName: string): boolean {
  if (VOLATILE_ARTIFACTS.has(fileName)) return true;

  const ext = path.extname(fileName).toLowerCase();
  if (VOLATILE_EXTENSIONS.has(ext)) return true;

  // Journal files with timestamps: journal-*.log
  if (fileName.startsWith("journal-") && fileName.endsWith(".log")) return true;

  return false;
}

/**
 * Resolve the active branch according to ADR-012 precedence:
 * 1. KIBI_BRANCH env var (if set)
 * 2. Git active branch (from git branch --show-current)
 * 3. Outside any Git repository: the reserved no-Git store identity
 * 4. Diagnostic failure (no silent fallback)
 *
 * @param workspaceRoot - The workspace root directory
 * @returns BranchResolutionResult with either the branch name or an error
 */
export function resolveActiveBranch(
  workspaceRoot: string = process.cwd(),
): BranchResolutionResult {
  // 1. Check KIBI_BRANCH env var first (highest precedence)
  const envBranch = getBranchOverride();
  if (envBranch) {
    // Validate the env branch name
    if (!isValidBranchName(envBranch)) {
      return {
        error: `Invalid branch name from KIBI_BRANCH environment variable: '${envBranch}'`,
        code: "ENV_OVERRIDE",
      };
    }
    if (envBranch.startsWith(RESERVED_BRANCH_PREFIX)) {
      return {
        error: `KIBI_BRANCH='${envBranch}' names a store Kibi reserves for itself (${RESERVED_BRANCH_PREFIX}*); choose another name.`,
        code: "ENV_OVERRIDE",
      };
    }
    const noGit = explicitWorkspaceWithoutGit(workspaceRoot);
    if (noGit !== null) return { branch: envBranch, noGit };
    return gitMissingIn(workspaceRoot)
      ? { branch: envBranch, gitMissing: true }
      : { branch: envBranch };
  }

  // 2. Try to get the current git branch
  try {
    const branch = defaultDeps
      .execSync("git branch --show-current", {
        cwd: workspaceRoot,
        encoding: "utf8",
        timeout: 5000,
        stdio: ["pipe", "pipe", "pipe"],
      })
      .trim();

    if (!branch) {
      // Empty result means detached HEAD
      const atHead = uniqueBranchAtHead(workspaceRoot);
      if (atHead) return { branch: atHead };
      return {
        error: getBranchDiagnostic(undefined, "Git is in detached HEAD state"),
        code: "DETACHED_HEAD",
      };
    }

    // Validate the branch name
    if (!isValidBranchName(branch)) {
      return {
        error: `Invalid branch name detected: '${branch}'`,
        code: "UNKNOWN_ERROR",
      };
    }

    // Git branch names are the branch identity.  Do not normalize master,
    // main, or any other branch name: the KB is branch-local state.
    return { branch };
  } catch (error) {
    // Try alternative: git rev-parse --abbrev-ref HEAD
    try {
      const branch = defaultDeps
        .execSync("git rev-parse --abbrev-ref HEAD", {
          cwd: workspaceRoot,
          encoding: "utf8",
          timeout: 5000,
          stdio: ["pipe", "pipe", "pipe"],
        })
        .trim();

      if (branch === "HEAD") {
        const atHead = uniqueBranchAtHead(workspaceRoot);
        if (atHead) return { branch: atHead };
        return {
          error: getBranchDiagnostic(
            undefined,
            "Git is in detached HEAD state",
          ),
          code: "DETACHED_HEAD",
        };
      }

      if (!branch) {
        return {
          error: getBranchDiagnostic(
            undefined,
            "Unable to determine git branch",
          ),
          code: "UNBORN_BRANCH",
        };
      }

      if (!isValidBranchName(branch)) {
        return {
          error: `Invalid branch name detected: '${branch}'`,
          code: "UNKNOWN_ERROR",
        };
      }

      return { branch };
    } catch {
      // Git could not report a branch: ask the one classifier whether this
      // workspace is outside Git, or a repository Kibi cannot read.
      const vcs = defaultDeps.probeVcs(workspaceRoot);
      if (vcs.kind === "none")
        return { branch: NO_GIT_KB_BRANCH, noGit: vcs.reason };
      if (vcs.kind === "git_missing") {
        // The name came from a file, not from Git: hold it to Git's rules.
        return isValidBranchName(vcs.branch)
          ? { branch: vcs.branch, gitMissing: true }
          : {
              error: gitMissingRefusal(
                `HEAD names the invalid branch '${vcs.branch}'`,
              ),
              code: "GIT_NOT_AVAILABLE",
            };
      }
      if (vcs.kind === "unresolved") {
        return {
          error: vcs.reason,
          code: vcs.code === "BRANCH_UNRESOLVED" ? "UNKNOWN_ERROR" : vcs.code,
        };
      }
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        error: getBranchDiagnostic(undefined, errorMessage),
        code: "UNKNOWN_ERROR",
      };
    }
  }
}

/**
 * Why a workspace whose store KIBI_BRANCH names has no Git repository, or
 * null. A `.git` entry at or above the root settles it without spawning Git,
 * so an explicit override inside a repository (CI) costs nothing extra.
 */
function explicitWorkspaceWithoutGit(
  workspaceRoot: string,
): NoGitReason | null {
  if (findRepositoryMarker(workspaceRoot) !== null) return null;
  const vcs = defaultDeps.probeVcs(workspaceRoot);
  return vcs.kind === "none" ? vcs.reason : null;
}

/**
 * Resolve the Git administrative directory for a workspace when `.git` exists
 * on disk (either a `.git/` directory or a linked worktree `.git` file).
 */
function resolveLocalGitDir(workspaceRoot: string): string | null {
  const marker = findRepositoryMarker(workspaceRoot);
  if (marker === null) return null;
  if (statSync(marker).isDirectory()) return marker;
  const text = readFileSync(marker, "utf8").trim();
  if (!text.startsWith("gitdir:")) return null;
  const target = text.slice("gitdir:".length).trim();
  return target ? path.resolve(path.dirname(marker), target) : null;
}

/**
 * Whether Git is mid-rebase/am in this checkout. During `git rebase <base>`,
 * HEAD is temporarily detached at `<base>` before or between replayed commits,
 * so attributing HEAD to `<base>` would attach and mutate the wrong branch KB.
 */
function hasActiveGitRebase(workspaceRoot: string): boolean {
  const gitDir = resolveLocalGitDir(workspaceRoot);
  if (gitDir === null) return false;
  return (
    existsSync(path.join(gitDir, "rebase-merge")) ||
    existsSync(path.join(gitDir, "rebase-apply"))
  );
}

/**
 * A detached HEAD that exactly one local branch points at is that branch's
 * commit, so its knowledge base is the exact one for this checkout (a
 * `git checkout <sha>` of a branch tip, or a tool that detaches before
 * running). Zero or several candidates — or an active `git rebase` — stay a
 * DETACHED_HEAD diagnostic: no branch is guessed.
 */
function uniqueBranchAtHead(workspaceRoot: string): string | null {
  if (hasActiveGitRebase(workspaceRoot)) return null;
  const names = branchesAtHead(workspaceRoot);
  if (names.length !== 1) return null;
  const name = names[0] as string;
  return isValidBranchName(name) ? name : null;
}

/** Local branch names whose tip is HEAD, sorted; empty when Git cannot say. */
function branchesAtHead(workspaceRoot: string): string[] {
  try {
    return defaultDeps
      .execFileSync(
        "git",
        ["branch", "--points-at", "HEAD", "--format=%(refname:short)"],
        {
          cwd: workspaceRoot,
          encoding: "utf8",
          timeout: 5000,
          stdio: ["pipe", "pipe", "pipe"],
        },
      )
      .toString()
      .split("\n")
      .map((name) => name.trim())
      .filter((name) => name.length > 0 && !name.startsWith("("))
      .sort();
  } catch {
    return [];
  }
}

function headCommit(workspaceRoot: string): string | null {
  try {
    const head = defaultDeps
      .execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
        cwd: workspaceRoot,
        encoding: "utf8",
        timeout: 5000,
        stdio: ["pipe", "pipe", "pipe"],
      })
      .toString()
      .trim();
    return /^[0-9a-f]{40,64}$/u.test(head) ? head : null;
  } catch {
    return null;
  }
}

function describeBranchesAtHead(branches: readonly string[]): string {
  return branches.length === 0
    ? "no local branch points at it"
    : `${branches.length} local branches point at it (${branches.join(", ")}), so no single branch KB is implied`;
}

/**
 * The read-only notice of a detached snapshot. A process serving a KB
 * dependency (KIBI_KB_DEPENDENCY, set by the dependency scope) names the
 * dependency and its pin instead of a detached HEAD a person checked out.
 */
function detachedSnapshotNotice(
  head: string,
  branches: readonly string[],
  storePath: string,
): string {
  const dependency = process.env.KIBI_KB_DEPENDENCY?.trim();
  if (dependency) {
    return `KB dependency ${dependency}: read-only answers come from that repository's own KB at the pinned commit (store ${storePath}), kept apart from this project's KB; writes are refused.`;
  }
  return `Detached HEAD at ${head.slice(0, 12)}: ${describeBranchesAtHead(branches)}. Read-only answers come from a snapshot compiled from this checkout's tracked sources (store ${storePath}); writes are refused until a branch is checked out.`;
}

/**
 * Resolve the attachment for a read-only operation.
 *
 * Identical to {@link resolveBranchAttachment} except on a detached HEAD that
 * no single local branch points at (a CI checkout of a bare SHA, or a commit
 * two branches share). Such a checkout has no exact branch identity, and no
 * other branch's KB may stand in for it, so reads are served from a snapshot
 * compiled from this checkout's tracked sources. The result carries a notice
 * naming that store and stating that writes are refused.
 */
export function resolveReadBranchAttachment(
  workspaceRoot: string = process.cwd(),
): BranchAttachment | BranchResolutionError {
  const attachment = resolveBranchAttachment(workspaceRoot);
  if (!("error" in attachment) || attachment.code !== "DETACHED_HEAD") {
    return attachment;
  }
  const head = headCommit(workspaceRoot);
  if (head === null) return attachment;
  const branches = branchesAtHead(workspaceRoot);
  const storePath = branchStorePath(workspaceRoot, DETACHED_SNAPSHOT_KB_BRANCH);
  if (
    existsSync(storePath) &&
    !branchStoreManifestMatches(storePath, DETACHED_SNAPSHOT_KB_BRANCH)
  ) {
    return {
      error: `Detached HEAD snapshot store identity mismatch at ${storePath}; refusing to read it.`,
      code: "AMBIGUOUS_ATTACHMENT",
    };
  }
  return {
    gitBranch: "HEAD",
    kbBranch: DETACHED_SNAPSHOT_KB_BRANCH,
    storePath,
    kind: "detached_snapshot",
    migrationRequired: false,
    readOnly: {
      head,
      branchesAtHead: branches,
      notice: detachedSnapshotNotice(head, branches, storePath),
    },
  };
}

/**
 * Actionable refusal for a write attempted on a detached HEAD. Reads keep
 * working through the snapshot; a write needs an exact branch identity.
 */
export function detachedHeadWriteRefusal(
  operation: string,
  workspaceRoot: string = process.cwd(),
): string {
  const head = headCommit(workspaceRoot);
  const branches = branchesAtHead(workspaceRoot);
  const where =
    head === null
      ? "HEAD is detached"
      : `HEAD is detached at ${head.slice(0, 12)} and ${describeBranchesAtHead(branches)}`;
  const switchHint =
    branches.length > 0
      ? `'git switch ${branches[0]}' (or another branch at HEAD)`
      : "'git switch -c <branch>'";
  return `${operation} writes the branch KB, but ${where}. Check out a branch first: ${switchHint}, or set KIBI_BRANCH to name the branch explicitly. Read-only operations (search, query, status, check, coverage, graph) keep working on a detached HEAD from a read-only snapshot of the checkout.`;
}

/**
 * Refusal for an engine-backed operation while the branch is attached
 * through a legacy literal-named store. The KB engine serves only the hashed
 * store, so the operation would read and create an empty store beside the
 * legacy one instead of the knowledge it holds.
 */
export function legacyAttachmentRefusal(
  attachment: Pick<BranchAttachment, "gitBranch" | "storePath">,
  operation: string,
): string {
  return `Legacy branch store ${attachment.storePath} for '${attachment.gitBranch}' must be migrated before '${operation}' runs. Preview the migration with 'kibi migrate', then apply it with 'kibi migrate --apply-safe <planHash>'.`;
}

/**
 * Resolve the storage namespace without treating any branch as canonical.
 * Literal branch-named stores are read-compatible legacy storage only. The
 * active Git identity always remains the exact branch name.
 */
export function resolveBranchAttachment(
  workspaceRoot: string = process.cwd(),
): BranchAttachment | BranchResolutionError {
  const active = resolveActiveBranch(workspaceRoot);
  if ("error" in active) return active;
  const explicit = Boolean(getBranchOverride());
  const migrationRoot = path.join(
    path.resolve(workspaceRoot),
    ".kb",
    "recovery",
    "branch-migrations",
  );
  if (existsSync(migrationRoot)) {
    for (const journalName of readdirSync(migrationRoot)) {
      if (!journalName.endsWith(".json")) continue;
      try {
        const journal = JSON.parse(
          readFileSync(path.join(migrationRoot, journalName), "utf8"),
        ) as { state?: unknown };
        if (journal.state !== "committed" && journal.state !== "rolled_back") {
          const id = journalName.slice(0, -5);
          return {
            error: `Incomplete branch migration journal '${id}' blocks attachment. Preview recovery with 'kibi branch migrate --recover-journal ${id}', then apply that exact recovery action.`,
            code: "MIGRATION_RECOVERY_REQUIRED",
          };
        }
      } catch {
        return unreadableMigrationJournalError(journalName);
      }
    }
  }
  const exactPath = branchStorePath(workspaceRoot, active.branch);
  const legacyPath = legacyBranchStorePath(workspaceRoot, active.branch);
  if (existsSync(exactPath) && existsSync(legacyPath)) {
    return {
      error: `Ambiguous branch storage: both the hashed store ${exactPath} and legacy store ${legacyPath} exist for '${active.branch}'. Preview an explicit migration before continuing.`,
      code: "AMBIGUOUS_ATTACHMENT",
    };
  }
  const gitMissing =
    active.gitMissing === true
      ? { gitMissing: { notice: gitMissingAdvisory(active.branch) } }
      : {};
  if (existsSync(legacyPath)) {
    return {
      ...gitMissing,
      gitBranch: active.branch,
      kbBranch: active.branch,
      storePath: legacyPath,
      kind: "legacy_compat",
      migrationRequired: true,
    };
  }
  // An exact hash directory is an identity fence, not merely a convenient
  // pathname. A missing, malformed, or mismatched manifest must never be
  // silently attached to the active Git ref.
  if (
    existsSync(exactPath) &&
    !branchStoreManifestMatches(exactPath, active.branch)
  ) {
    return {
      error: `Branch store identity manifest mismatch at ${exactPath}; refusing to attach it to '${active.branch}'.`,
      code: "AMBIGUOUS_ATTACHMENT",
    };
  }
  const attachment: BranchAttachment = {
    gitBranch: active.branch,
    kbBranch: active.branch,
    storePath: exactPath,
    kind: explicit ? "explicit_override" : active.noGit ? "no_git" : "exact",
    migrationRequired: false,
    ...gitMissing,
  };
  if (active.noGit !== undefined) {
    attachment.noGit = {
      reason: active.noGit,
      explicitOverride: explicit,
      notice: noGitAdvisory(active.noGit, explicit ? active.branch : undefined),
    };
  }
  return attachment;
}

/**
 * Check if the repository is in detached HEAD state.
 *
 * @param workspaceRoot - The workspace root directory
 * @returns true if in detached HEAD, false otherwise
 */
export function isDetachedHead(workspaceRoot: string = process.cwd()): boolean {
  try {
    const branch = defaultDeps
      .execSync("git rev-parse --abbrev-ref HEAD", {
        cwd: workspaceRoot,
        encoding: "utf8",
        timeout: 5000,
        stdio: ["pipe", "pipe", "pipe"],
      })
      .trim();

    return branch === "HEAD";
  } catch {
    return true;
  }
}

/**
 * Get a detailed diagnostic message for branch resolution failures.
 *
 * @param branch - The branch that was detected (if any)
 * @param error - The error message or context
 * @returns A formatted diagnostic message
 */
export function getBranchDiagnostic(
  branch: string | undefined,
  error: string,
): string {
  const lines: string[] = ["Branch Resolution Failed", "", `Reason: ${error}`];

  if (branch) {
    lines.push(`Detected branch: ${branch}`);
  }

  lines.push(
    "",
    "Resolution options:",
    "1. Set KIBI_BRANCH environment variable to explicitly specify the branch:",
    "   export KIBI_BRANCH=main",
    "",
    "2. Ensure you are in a git repository with a valid checked-out branch",
    "",
    "3. If in detached HEAD state, create or checkout a branch:",
    "   git checkout -b my-branch",
  );

  return lines.join("\n");
}

/**
 * Validate a branch name for safety and correctness.
 *
 * @param name - The branch name to validate
 * @returns true if valid, false otherwise
 */
export function isValidBranchName(name: string): boolean {
  if (!name || name.length > 255) return false;

  const hasControlCharacter = [...name].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x20 || codePoint === 0x7f;
  });

  // Reject path traversal and problematic patterns. A POSIX absolute path
  // starts with "/"; a Windows one holds "\\" or ":", both rejected below.
  if (
    name.includes("..") ||
    name.startsWith("/") ||
    name.includes("//") ||
    name.endsWith("/") ||
    name.endsWith(".") ||
    name.includes("\\") ||
    name.startsWith("-") ||
    name.includes("@{") ||
    hasControlCharacter ||
    /[~^:?*\[\]]/.test(name)
  ) {
    return false;
  }

  // Git rejects a ref component that starts with a dot or ends in `.lock`.
  // Keep this check local (rather than shelling out for every validation) so
  // env/config validation remains deterministic while matching the relevant
  // `git check-ref-format --branch` rules.
  const components = name.split("/");
  if (
    components.some(
      (component) => component.startsWith(".") || component.endsWith(".lock"),
    )
  ) {
    return false;
  }

  try {
    defaultDeps.execFileSync("git", ["check-ref-format", "--branch", name], {
      stdio: ["ignore", "ignore", "ignore"],
      timeout: 5000,
    });
    return true;
  } catch (error) {
    // Without Git (it cannot be spawned) the local rules above decide; any
    // answer Git gives, including a refusal, stands.
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

/**
 * Copy a clean snapshot from source branch to target branch, excluding
 * volatile artifacts like sync-cache.json, lock files, and journal files.
 *
 * @param sourcePath - Path to the source branch KB directory
 * @param targetPath - Path to the target branch KB directory
 * @throws Error if the copy fails
 */
export function copyCleanSnapshot(
  sourcePath: string,
  targetPath: string,
): void {
  if (!existsSync(sourcePath)) {
    throw new Error(`Source branch KB does not exist: ${sourcePath}`);
  }

  // Create target directory
  mkdirSync(targetPath, { recursive: true });

  // Recursively copy, excluding volatile artifacts
  copyDirectoryClean(sourcePath, targetPath);
}

/**
 * Recursively copy a directory, excluding volatile artifacts.
 */
function copyDirectoryClean(sourceDir: string, targetDir: string): void {
  const entries = readdirSync(sourceDir);

  for (const entry of entries) {
    // Skip volatile artifacts
    if (isVolatileArtifact(entry)) {
      continue;
    }

    const sourcePath = path.join(sourceDir, entry);
    const targetPath = path.join(targetDir, entry);
    const stat = statSync(sourcePath);

    if (stat.isDirectory()) {
      // Recursively copy subdirectory
      mkdirSync(targetPath, { recursive: true });
      copyDirectoryClean(sourcePath, targetPath);
    } else {
      // Copy file
      copyFileSync(sourcePath, targetPath);
    }
  }
}
