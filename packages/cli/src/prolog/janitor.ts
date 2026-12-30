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

import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  RECLAIM_CLAIM_SUFFIX,
  STALE_RECLAIM_CLAIM_MS,
  claimLockReclaim,
  findUnfinishedRecoveryJournals,
} from "../operations/mutation/workspace-mutation-lock.js";
import {
  DETACHED_SNAPSHOT_KB_BRANCH,
  resolveActiveBranch,
} from "../utils/branch-resolver.js";
import { readBranchStoreManifest } from "../utils/branch-store-locator.js";
import { canonicalFilesystemPath } from "../utils/canonical-path.js";
import { engineSocketKey } from "../utils/engine-socket-key.js";
import {
  STORE_LOCK_TAKEOVER_FILE,
  STORE_LOCK_TAKEOVER_VISIBLE_MS,
  type StoreLockHolderState,
  breakStoreLock,
  classifyStoreLockHolder,
  isProcessAlive,
  readStoreLockOwner,
  readStoreLockTakeover,
} from "./store-lock.js";

/**
 * Orphan janitor for engine daemons and branch-store locks.
 *
 * Kibi's lock stewardship records who holds a branch store, but recorded
 * state alone still needs a sweep: daemons killed outright leave sockets and
 * pid files, worktree removals strand daemons whose workspace is gone, and
 * crashed engines leave journals behind. The janitor classifies each piece
 * of evidence and cleans only what is provably stale.
 */

export interface StoreLockFinding {
  readonly kind: "store-lock";
  readonly storePath: string;
  readonly workspaceRoot?: string;
  readonly pid?: number;
  readonly startedAt?: string;
  readonly holderState: StoreLockHolderState;
  readonly workspaceExists: boolean;
  readonly action: "clean" | "kill-and-clean" | "keep";
}

export interface SocketFinding {
  readonly kind: "socket";
  readonly socketPath: string;
  readonly pid?: number;
  readonly holderState: StoreLockHolderState;
  readonly action: "clean" | "keep";
}

/**
 * A stale-lock takeover record past its visibility window: kb_status no
 * longer reports it, so it is only clutter in the branch store.
 */
export interface TakeoverRecordFinding {
  readonly kind: "takeover-record";
  readonly storePath: string;
  readonly recordPath: string;
  /** When the takeover happened (the file's mtime for an unreadable record). */
  readonly at: string;
  readonly brokenPid?: number;
  readonly action: "clean";
}

/**
 * A `.kb/recovery/source-authoring.lock` (or leftover `.reclaimed-*` tombstone
 * or `.reclaim` claim) left behind by a crashed or interrupted source mutation.
 * A lock is cleaned only when no live process holds it and no unfinished
 * recovery journal exists; a claim only once it is abandoned.
 */
export interface SourceMutationLockFinding {
  readonly kind: "source-mutation-lock";
  readonly lockPath: string;
  readonly pid?: number;
  readonly holderState:
    | StoreLockHolderState
    | "missing-owner"
    | "corrupt"
    | "tombstone"
    | "recovery-required"
    | "reclaim-in-progress"
    | "abandoned-reclaim-claim";
  readonly unfinishedJournals: readonly string[];
  readonly action: "clean" | "keep";
}

export type JanitorFinding =
  | StoreLockFinding
  | SocketFinding
  | TakeoverRecordFinding
  | SourceMutationLockFinding;

export interface JanitorOptions {
  /** Branch stores live under <workspaceRoot>/.kb/branches. */
  readonly workspaceRoot: string;
  /** Runtime directory holding daemon sockets and pid files. */
  readonly runtimeDirectory: string;
  /** Also sweep runtime-directory sockets from other workspaces. */
  readonly all?: boolean;
  /** Execute cleanups; when false the scan only reports (dry run). */
  readonly apply?: boolean;
  /** Clock for the takeover-record age; defaults to the current time. */
  readonly now?: Date;
  /** How the source-lock sweep claims the lock; a test replaces it. */
  readonly claimLockReclaim?: typeof claimLockReclaim;
}

/** Scan one branch store's ownership journal and clean stale artifacts. */
export function sweepStoreLock(
  storePath: string,
  apply: boolean,
): StoreLockFinding | null {
  const journal = readStoreLockOwner(storePath);
  if (journal === null) return null;
  const owner = journal.owner;
  const holderState = classifyStoreLockHolder(owner);
  const workspaceRoot = owner.workspaceRoot;
  // existsSync answers false for an undefined path.
  const workspaceExists = existsSync(workspaceRoot as string);
  const workspaceVerifiablyGone =
    workspaceRoot !== undefined && !workspaceExists;
  let action: StoreLockFinding["action"];
  if (holderState === "dead") {
    action = "clean";
  } else if (
    (holderState === "alive" || holderState === "self") &&
    workspaceVerifiablyGone
  ) {
    // A live daemon whose workspace is verifiably gone can never serve
    // again; the watchdog should have stopped it already — this is the
    // backstop. A journal without workspaceRoot stays hands-off: absence of
    // evidence is not evidence of a removed workspace.
    action = "kill-and-clean";
  } else {
    action = "keep";
  }
  if (apply && action !== "keep") {
    // Only a holder with a numeric pid classifies as alive or self.
    if (action === "kill-and-clean") {
      try {
        process.kill(owner.pid as number, "SIGTERM");
      } catch {
        // Already gone — fall through to artifact cleanup.
      }
    }
    // Same artifact sweep as the attach-takeover path, so the janitor and
    // the takeover agree on what stale artifacts exist.
    breakStoreLock(join(storePath, "rdf"));
  }
  return {
    kind: "store-lock",
    storePath,
    ...(workspaceRoot !== undefined ? { workspaceRoot } : {}),
    ...(owner.pid !== undefined ? { pid: owner.pid } : {}),
    ...(owner.startedAt !== undefined ? { startedAt: owner.startedAt } : {}),
    holderState,
    workspaceExists,
    action,
  };
}

/** Scan all branch stores under <workspaceRoot>/.kb/branches. */
export function sweepWorkspaceStoreLocks(
  options: JanitorOptions,
): StoreLockFinding[] {
  const branchesDir = join(options.workspaceRoot, ".kb", "branches");
  if (!existsSync(branchesDir)) return [];
  const findings: StoreLockFinding[] = [];
  for (const entry of readdirSync(branchesDir)) {
    const storePath = join(branchesDir, entry);
    if (!existsSync(join(storePath, "storage.json"))) continue;
    const finding = sweepStoreLock(storePath, options.apply === true);
    if (finding !== null) findings.push(finding);
  }
  return findings;
}

/**
 * Report, and with apply delete, the stale-lock takeover records under
 * <workspaceRoot>/.kb/branches that are older than the window kb_status
 * shows them for. Fresh records are kept and not reported.
 */
export function sweepStoreLockTakeoverRecords(
  options: JanitorOptions,
): TakeoverRecordFinding[] {
  const branchesDir = join(options.workspaceRoot, ".kb", "branches");
  if (!existsSync(branchesDir)) return [];
  const now = (options.now ?? new Date()).getTime();
  const findings: TakeoverRecordFinding[] = [];
  for (const entry of readdirSync(branchesDir)) {
    const storePath = join(branchesDir, entry);
    const recordPath = join(storePath, STORE_LOCK_TAKEOVER_FILE);
    let at: string;
    let brokenPid: number | null = null;
    try {
      const record = readStoreLockTakeover(storePath);
      if (record !== null) {
        at = record.at;
        brokenPid = record.brokenPid;
      } else {
        // An unreadable record is dated by its mtime; without a record
        // statSync throws and the store is skipped.
        at = statSync(recordPath).mtime.toISOString();
      }
    } catch {
      continue;
    }
    if (now - Date.parse(at) <= STORE_LOCK_TAKEOVER_VISIBLE_MS) continue;
    // The record was just read, so it exists.
    if (options.apply === true) rmSync(recordPath);
    findings.push({
      kind: "takeover-record",
      storePath,
      recordPath,
      at,
      ...(brokenPid !== null ? { brokenPid } : {}),
      action: "clean",
    });
  }
  return findings;
}

function workspaceSocketFilename(
  canonicalRoot: string,
  branch: string,
): string {
  return `kibi-${engineSocketKey(canonicalRoot, branch)}.sock`;
}

function workspaceBranches(workspaceRoot: string): ReadonlySet<string> {
  const branches = new Set<string>([DETACHED_SNAPSHOT_KB_BRANCH]);
  const branchesDir = join(workspaceRoot, ".kb", "branches");
  if (existsSync(branchesDir)) {
    for (const entry of readdirSync(branchesDir)) {
      const manifest = readBranchStoreManifest(join(branchesDir, entry));
      branches.add(manifest !== null ? manifest.branch : entry);
    }
  }
  const active = resolveActiveBranch(workspaceRoot);
  if ("branch" in active) {
    branches.add(active.branch);
  }
  try {
    const output = execFileSync(
      "git",
      ["for-each-ref", "--format=%(refname:short)", "refs/heads"],
      {
        cwd: workspaceRoot,
        encoding: "utf8",
        timeout: 5000,
        // rationale: only keeps git's stdin closed and its stderr off the
        // terminal; the branch list on stdout is the same either way.
        // Stryker disable next-line ArrayDeclaration
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
    for (const name of output.split("\n")) {
      if (name.length > 0) branches.add(name);
    }
  } catch {
    // A workspace that is gone, is not a Git repository, or has no usable
    // Git: branch stores, KIBI_BRANCH and the detached snapshot still cover
    // known sockets.
  }
  return branches;
}

function workspaceSocketNames(workspaceRoot: string): ReadonlySet<string> {
  let canonicalRoot: string;
  try {
    canonicalRoot = canonicalFilesystemPath(workspaceRoot);
  } catch {
    canonicalRoot = resolve(workspaceRoot);
  }
  const names = new Set<string>();
  for (const branch of workspaceBranches(workspaceRoot)) {
    names.add(workspaceSocketFilename(canonicalRoot, branch));
  }
  return names;
}

/**
 * Sweep runtime-directory daemon sockets. By default only sockets belonging to
 * `options.workspaceRoot` are inspected; pass `all: true` to also sweep sockets
 * from other workspaces. A socket is stale when its pid file records a dead
 * process.
 */
export function sweepRuntimeSockets(options: JanitorOptions): SocketFinding[] {
  if (!existsSync(options.runtimeDirectory)) return [];
  const socketEntries = readdirSync(options.runtimeDirectory).filter((entry) =>
    entry.endsWith(".sock"),
  );
  if (socketEntries.length === 0) return [];
  const allowed =
    options.all === true ? null : workspaceSocketNames(options.workspaceRoot);
  const findings: SocketFinding[] = [];
  for (const entry of socketEntries) {
    if (allowed !== null && !allowed.has(entry)) continue;
    const socketPath = join(options.runtimeDirectory, entry);
    const pidPath = `${socketPath}.pid`;
    let pid: number | undefined;
    try {
      // parseInt skips surrounding whitespace; NaN is not > 0.
      const parsed = Number.parseInt(String(readFileSync(pidPath)), 10);
      if (parsed > 0) pid = parsed;
    } catch {
      // No pid file, or the daemon being swept removed it mid-scan: leave
      // the pid unknown rather than failing the whole run.
    }
    const holderState =
      pid === undefined ? "unknown" : isProcessAlive(pid) ? "alive" : "dead";
    const stale = holderState === "dead";
    if (stale && options.apply === true) {
      rmSync(socketPath, { force: true });
      rmSync(pidPath, { force: true });
    }
    findings.push({
      kind: "socket",
      socketPath,
      ...(pid !== undefined ? { pid } : {}),
      holderState,
      action: stale ? "clean" : "keep",
    });
  }
  return findings;
}

/**
 * How old a source lock without a readable owner record must be before the
 * janitor treats it as stale. Acquire publishes the owner record right after
 * creating the lock directory, and release removes it right before removing
 * the directory, so a younger lock may belong to a live writer.
 */
export const UNOWNED_SOURCE_LOCK_GRACE_MS = 60_000;

/** Milliseconds since the newest change to the lock directory or its owner record. */
function unownedLockAgeMs(
  lockPath: string,
  ownerPath: string,
  now: number,
): number {
  let newest = 0;
  for (const target of [lockPath, ownerPath]) {
    try {
      newest = Math.max(newest, statSync(target).mtimeMs);
    } catch {
      // A missing owner record leaves the directory's own time.
    }
  }
  return now - newest;
}

/**
 * Scan `<workspaceRoot>/.kb/recovery/` for `source-authoring.lock` and any
 * leftover `source-authoring.lock.reclaimed-*` tombstones. A live holder or an
 * unfinished recovery journal keeps the lock intact; a dead, missing-owner, or
 * corrupt lock with no unfinished journals is cleanable (and removed on
 * `apply: true`). A missing-owner or corrupt lock is cleanable only once it is
 * older than {@link UNOWNED_SOURCE_LOCK_GRACE_MS}: a writer that has just
 * created the lock directory, and not yet published its owner record, holds a
 * live lock in exactly that state.
 *
 * A `.reclaim` claim younger than {@link STALE_RECLAIM_CLAIM_MS} belongs to a
 * writer that is reclaiming the lock, so nothing else of the lock is swept. On
 * apply the janitor holds that claim itself while it removes anything.
 */
export function sweepSourceMutationLock(
  options: JanitorOptions,
): SourceMutationLockFinding[] {
  const recoveryDir = join(options.workspaceRoot, ".kb", "recovery");
  if (!existsSync(recoveryDir)) return [];
  const unfinishedJournals = findUnfinishedRecoveryJournals(
    options.workspaceRoot,
  );
  const lockPath = join(recoveryDir, "source-authoring.lock");
  const claimPath = `${lockPath}${RECLAIM_CLAIM_SUFFIX}`;
  const now = (options.now ?? new Date()).getTime();
  const findings: SourceMutationLockFinding[] = [];
  const claimFinding = (abandoned: boolean): SourceMutationLockFinding => ({
    kind: "source-mutation-lock",
    lockPath: claimPath,
    holderState: abandoned ? "abandoned-reclaim-claim" : "reclaim-in-progress",
    unfinishedJournals,
    action: abandoned ? "clean" : "keep",
  });

  const claim = statSync(claimPath, { throwIfNoEntry: false });
  const takeClaim = options.claimLockReclaim ?? claimLockReclaim;
  if (claim !== undefined) {
    const abandoned = now - claim.mtimeMs > STALE_RECLAIM_CLAIM_MS;
    findings.push(claimFinding(abandoned));
    if (!abandoned) return findings;
    // A refused claim removes the abandoned one.
    if (options.apply === true) {
      takeClaim(lockPath, undefined, () => now);
    }
  }
  const sweep = () => [
    ...findings,
    ...sweepLockEntries(options, lockPath, now, unfinishedJournals),
  ];
  if (options.apply !== true) return sweep();
  const release = takeClaim(lockPath);
  // A writer claimed the reclaim after the check above.
  if (release === undefined) return [...findings, claimFinding(false)];
  try {
    return sweep();
  } finally {
    release();
  }
}

/** The tombstones and the lock itself; on apply the caller holds the claim. */
function sweepLockEntries(
  options: JanitorOptions,
  lockPath: string,
  now: number,
  unfinishedJournals: readonly string[],
): SourceMutationLockFinding[] {
  const recoveryDir = dirname(lockPath);
  const findings: SourceMutationLockFinding[] = [];

  for (const entry of readdirSync(recoveryDir)) {
    if (entry.startsWith("source-authoring.lock.reclaimed-")) {
      const tombstonePath = join(recoveryDir, entry);
      if (options.apply === true) {
        // rationale: the tombstone was just listed, so force only matters in a
        // race with another cleaner; dropping it changes no tested outcome.
        // Stryker disable next-line BooleanLiteral
        rmSync(tombstonePath, { recursive: true, force: true });
      }
      findings.push({
        kind: "source-mutation-lock",
        lockPath: tombstonePath,
        holderState: "tombstone",
        unfinishedJournals,
        action: "clean",
      });
    }
  }

  if (!existsSync(lockPath)) return findings;

  const ownerPath = join(lockPath, "owner.json");
  let pid: number | undefined;
  let holderState: SourceMutationLockFinding["holderState"];
  if (!existsSync(ownerPath)) {
    holderState = "missing-owner";
  } else {
    try {
      const parsed = JSON.parse(readFileSync(ownerPath, "utf8")) as {
        pid?: unknown;
        token?: unknown;
        acquiredAt?: unknown;
      };
      if (
        typeof parsed.pid === "number" &&
        typeof parsed.token === "string" &&
        typeof parsed.acquiredAt === "number"
      ) {
        pid = parsed.pid;
        holderState =
          pid === process.pid ? "self" : isProcessAlive(pid) ? "alive" : "dead";
      } else {
        holderState = "corrupt";
      }
    } catch {
      holderState = "corrupt";
    }
  }

  if (existsSync(join(lockPath, "recovery-required.json"))) {
    holderState = "recovery-required";
  }

  const unowned = holderState === "missing-owner" || holderState === "corrupt";
  const settled =
    !unowned ||
    unownedLockAgeMs(lockPath, ownerPath, now) >= UNOWNED_SOURCE_LOCK_GRACE_MS;
  const cleanable =
    (holderState === "dead" || unowned) &&
    settled &&
    unfinishedJournals.length === 0;
  if (cleanable && options.apply === true) {
    // rationale: the lock directory was just read, so force only matters in a
    // race with another cleaner; dropping it changes no tested outcome.
    // Stryker disable next-line BooleanLiteral
    rmSync(lockPath, { recursive: true, force: true });
  }
  findings.push({
    kind: "source-mutation-lock",
    lockPath,
    ...(pid !== undefined ? { pid } : {}),
    holderState,
    unfinishedJournals,
    action: cleanable ? "clean" : "keep",
  });
  return findings;
}

/**
 * Full janitor sweep across branch stores, expired takeover records,
 * workspace source-authoring locks, and runtime sockets (scoped to
 * `options.workspaceRoot` unless `all: true`).
 */
export function runJanitor(options: JanitorOptions): JanitorFinding[] {
  return [
    ...sweepWorkspaceStoreLocks(options),
    ...sweepStoreLockTakeoverRecords(options),
    ...sweepSourceMutationLock(options),
    ...sweepRuntimeSockets(options),
  ];
}
