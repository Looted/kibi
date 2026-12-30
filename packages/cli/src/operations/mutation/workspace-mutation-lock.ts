import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { InputError, OperationError } from "../../cli-errors.js";

/**
 * Portable cooperative mutex for Kibi source mutations. The lock protects
 * cooperating Kibi writers; arbitrary external processes remain outside this
 * protocol and cannot be CAS-protected by it.
 */

const DEFAULT_LOCK_FILE_RELATIVE = path.join(
  ".kb",
  "recovery",
  "source-authoring.lock",
);
const OWNER_FILE = "owner.json";
const RECOVERY_REQUIRED_MARKER = "recovery-required.json";
const DEFAULT_TIMEOUT_MS = 15_000;
const RETRY_INTERVAL_MS = 25;
const MAX_RELEASE_FILESYSTEM_ATTEMPTS = 3;
/** The claim directory a waiter holds while it reclaims a dead lock. */
export const RECLAIM_CLAIM_SUFFIX = ".reclaim";
/**
 * A claim directory older than this was abandoned by a claimer that died. A
 * live claimer cannot be that old: it holds the claim for a few filesystem
 * calls on the lock, which take milliseconds.
 */
export const STALE_RECLAIM_CLAIM_MS = 30_000;

export interface WorkspaceMutationLockFileSystem {
  readonly mkdirSync: (
    target: string,
    options?: { readonly recursive?: boolean },
  ) => void;
  readonly readFileSync: (target: string) => string;
  readonly writeFileSync: (
    target: string,
    data: string,
    options: { readonly encoding: "utf8"; readonly flag: "wx" },
  ) => void;
  readonly unlinkSync: (target: string) => void;
  readonly rmdirSync: (target: string) => void;
  /** Atomic rename; required to reclaim a lock from a dead holder. */
  readonly renameSync?: (from: string, to: string) => void;
  /** Modification time; without it no reclaim claim is taken as abandoned. */
  readonly mtimeMs?: (target: string) => number;
  /** Removes an abandoned reclaim claim that is not empty. */
  readonly removeTreeSync?: (target: string) => void;
}

const NODE_FILE_SYSTEM: WorkspaceMutationLockFileSystem = {
  mkdirSync: (target, options) => {
    mkdirSync(target, options);
  },
  readFileSync: (target) => readFileSync(target).toString(),
  writeFileSync: (target, data, options) => {
    writeFileSync(target, data, options);
  },
  unlinkSync: (target) => unlinkSync(target),
  rmdirSync: (target) => rmdirSync(target),
  renameSync: (from, to) => renameSync(from, to),
  mtimeMs: (target) => statSync(target).mtimeMs,
  removeTreeSync: (target) => rmSync(target, { recursive: true }),
};

export interface WorkspaceMutationLockOptions {
  readonly lockFileRelative?: string;
  readonly timeoutMs?: number;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly fileSystem?: WorkspaceMutationLockFileSystem;
  readonly isProcessAlive?: (pid: number) => boolean;
  /**
   * Decide whether a lock whose holder pid is verifiably not alive may be
   * reclaimed instead of failing closed with operator recovery. Called only
   * for a readable owner record whose pid is dead; a live, unverifiable,
   * corrupt or missing owner always keeps the fail-closed refusal.
   */
  readonly reclaimDeadHolder?: (holder: DeadLockHolder) => boolean;
  /**
   * Optional detail appended to SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED when
   * `reclaimDeadHolder` declines to reclaim a dead holder's lock (for example,
   * naming unfinished recovery journals under `.kb/recovery/`).
   */
  readonly deadHolderRefusalDetail?: () => string | undefined;
}

/** The owner record of a lock whose holder process is no longer alive. */
export interface DeadLockHolder {
  readonly pid: number;
  readonly token: string;
  readonly acquiredAt: number;
}

/** A dead holder's lock this acquisition reclaimed. */
export interface WorkspaceMutationLockReclaim extends DeadLockHolder {
  readonly reclaimedAt: number;
  readonly reclaimedByPid: number;
}

export class WorkspaceMutationLockError extends Error {
  override readonly name = "WorkspaceMutationLockError";
}

interface LockRecord {
  readonly pid: number;
  readonly token: string;
  readonly acquiredAt: number;
}

function lockPath(workspaceRoot: string, lockFileRelative: string): string {
  return path.join(workspaceRoot, lockFileRelative);
}

function randomToken(): string {
  return `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readLockRecord(content: string): LockRecord | null {
  try {
    // A primitive has none of the fields; null throws here and reads as
    // corrupt like any unparsable text.
    const parsed = JSON.parse(content) as Record<string, unknown>;
    return typeof parsed.pid === "number" &&
      typeof parsed.token === "string" &&
      typeof parsed.acquiredAt === "number"
      ? (parsed as unknown as LockRecord)
      : null;
  } catch {
    return null;
  }
}

function errorDetail(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = (error as NodeJS.ErrnoException).code;
  return code === undefined ? error.message : `${code}: ${error.message}`;
}

function errorCode(error: unknown): string | undefined {
  // A primitive reads no code; only null and undefined need the guard.
  return (error as NodeJS.ErrnoException | null | undefined)?.code;
}

function isTransientFilesystemError(error: unknown): boolean {
  const code = errorCode(error);
  return (
    code === "EBUSY" ||
    code === "EAGAIN" ||
    code === "EINTR" ||
    code === "EPERM"
  );
}

type RetryOutcome<T> =
  | { readonly ok: true; readonly value: T; readonly attempts: number }
  | { readonly ok: false; readonly error: unknown; readonly attempts: number };

function retryTransientFilesystemOperation<T>(
  operation: () => T,
  canRetry: (error: unknown) => boolean = () => true,
): RetryOutcome<T> {
  for (let attempts = 1; ; attempts += 1) {
    try {
      return { ok: true, value: operation(), attempts };
    } catch (error) {
      if (
        !isTransientFilesystemError(error) ||
        attempts === MAX_RELEASE_FILESYSTEM_ATTEMPTS ||
        !canRetry(error)
      ) {
        return { ok: false, error, attempts };
      }
    }
  }
}

function manualCleanupGuidance(target: string, ownerPath: string): string {
  return `To clean it safely, verify no operation is active, inspect ${ownerPath}, then run \`kibi engine janitor --apply\` (or remove ${target})`;
}

const SETTLED_RECOVERY_JOURNAL_STATES = new Set<unknown>([
  "committed",
  "rolled_back",
  "rejected",
]);

/**
 * Scan `<workspaceRoot>/.kb/recovery/*.json` for recovery journals that have
 * not reached a terminal settled state (`committed`, `rolled_back`, or
 * `rejected`). Unreadable or malformed journal files count as unfinished so
 * automatic reclaim fails closed when journal state is uncertain.
 */
export function findUnfinishedRecoveryJournals(
  workspaceRoot: string,
  options?: { readonly ignoreJournalId?: string },
): string[] {
  const recoveryDir = path.join(workspaceRoot, ".kb", "recovery");
  if (!existsSync(recoveryDir)) return [];
  let entries: string[];
  try {
    entries = readdirSync(recoveryDir);
  } catch {
    return ["<unreadable-recovery-dir>"];
  }
  const unfinished: string[] = [];
  for (const entry of entries) {
    if (!entry.endsWith(".json")) continue;
    const journalId = entry.slice(0, -".json".length);
    if (
      options?.ignoreJournalId !== undefined &&
      journalId === options.ignoreJournalId
    ) {
      continue;
    }
    const fullPath = path.join(recoveryDir, entry);
    try {
      // A journal that is not an object with a state throws or is not settled.
      const { state } = JSON.parse(readFileSync(fullPath, "utf8")) as {
        state?: unknown;
      };
      if (SETTLED_RECOVERY_JOURNAL_STATES.has(state)) continue;
    } catch {
      // Unreadable or corrupt journal: treat as unfinished (fail closed).
    }
    unfinished.push(journalId);
  }
  return unfinished.sort();
}

/**
 * Default dead-holder reclaim policy for source-mutating operations:
 * automatically reclaim a verifiably dead PID's lock when no unfinished
 * recovery journal exists under `.kb/recovery/`; otherwise refuse reclaim and
 * point the caller at the unfinished journal(s).
 */
export function reclaimDeadSourceLockPolicy(
  workspaceRoot: string,
  options?: { readonly ignoreJournalId?: string },
): Pick<
  WorkspaceMutationLockOptions,
  "reclaimDeadHolder" | "deadHolderRefusalDetail"
> {
  let blockedJournals: string[] = [];
  return {
    reclaimDeadHolder: () => {
      blockedJournals = findUnfinishedRecoveryJournals(workspaceRoot, options);
      return blockedJournals.length === 0;
    },
    deadHolderRefusalDetail: () => {
      if (blockedJournals.length === 0) return undefined;
      return `Unfinished recovery journal(s) present: ${blockedJournals.join(", ")}. Resume or repair via kb_apply_plan({ recoveryJournalId: "${blockedJournals[0]}" }) before retrying.`;
    },
  };
}

function removeLockDirectory(
  fileSystem: WorkspaceMutationLockFileSystem,
  target: string,
): void {
  const result = retryTransientFilesystemOperation(() =>
    fileSystem.rmdirSync(target),
  );
  if (result.ok) return;

  const ownerPath = path.join(target, OWNER_FILE);
  throw new WorkspaceMutationLockError(
    `failed to remove workspace mutation lock directory at ${target} after ${result.attempts} attempt(s): ${errorDetail(result.error)}; lock remains fail-closed. ${manualCleanupGuidance(target, ownerPath)}`,
  );
}

function removeLockOwner(
  fileSystem: WorkspaceMutationLockFileSystem,
  target: string,
  ownerPath: string,
  ignoreMissing: boolean,
): void {
  const result = retryTransientFilesystemOperation(() =>
    fileSystem.unlinkSync(ownerPath),
  );
  if (result.ok) return;

  const code = errorCode(result.error);
  if (ignoreMissing && code === "ENOENT") return;

  throw new WorkspaceMutationLockError(
    `failed to remove workspace mutation lock owner at ${ownerPath} after ${result.attempts} attempt(s): ${errorDetail(result.error)}; lock remains fail-closed. ${manualCleanupGuidance(target, ownerPath)}`,
  );
}

/** A lock with neither kind needs operator recovery (or a reclaim). */
type LockObservation = {
  readonly kind?: "live" | "missing";
  readonly description: string;
  /** Set only when the owner metadata is readable and its pid is dead. */
  readonly deadHolder?: LockRecord;
  readonly guidance?: string;
};

function observeExistingLock(
  fileSystem: WorkspaceMutationLockFileSystem,
  target: string,
  ownerPath: string,
  isProcessAlive: (pid: number) => boolean,
): LockObservation {
  let record: LockRecord | null = null;
  let source = "lock owner metadata";
  try {
    const content = fileSystem.readFileSync(ownerPath);
    // An owner file that exists but holds nothing yet is a write in progress
    // (a writer without an atomic rename), not corrupt metadata.
    if (content.trim() === "") {
      return { kind: "missing", description: "lock owner metadata is empty" };
    }
    record = readLockRecord(content);
  } catch (ownerError) {
    const ownerMissing = errorCode(ownerError) === "ENOENT";
    try {
      source = "legacy lock metadata";
      record = readLockRecord(fileSystem.readFileSync(target));
    } catch {
      // A lock directory without readable owner metadata is the normal
      // mkdir->owner-publish window (and the unlink->rmdir release window):
      // callers reread it for a bounded time before failing closed.
      // Any other owner read failure is not a creation gap.
      if (ownerMissing) {
        return {
          kind: "missing",
          description: "lock owner metadata is missing",
        };
      }
      return {
        description: "lock owner metadata is missing or unverifiable",
      };
    }
  }
  if (record === null) {
    return {
      description: `${source} is corrupt or unverifiable`,
    };
  }
  try {
    if (isProcessAlive(record.pid)) {
      return { kind: "live", description: `held by pid ${record.pid}` };
    }
  } catch {
    return {
      description: `holder pid ${record.pid} could not be verified as live`,
    };
  }
  const markerPath = path.join(target, RECOVERY_REQUIRED_MARKER);
  if (existsSync(markerPath)) {
    let markerReason = "explicit recovery-required marker is present";
    try {
      const parsed = JSON.parse(readFileSync(markerPath, "utf8")) as {
        reason?: unknown;
      };
      // A reason that is not a string throws here, like a malformed marker.
      markerReason = (parsed.reason as string).trim() || markerReason;
    } catch {
      // Malformed marker stays fail-closed.
    }
    return {
      description: `holder pid ${record.pid} left lock marked recovery-required (${markerReason})`,
      guidance: `Inspect ${markerPath} and reconcile any partial writes before removing ${target} manually; kibi engine janitor keeps recovery-required locks intact`,
    };
  }
  return {
    description: `holder pid ${record.pid} is not live`,
    // Legacy file locks are never reclaimed automatically.
    ...(source === "lock owner metadata" ? { deadHolder: record } : {}),
  };
}

/**
 * Whether the owner record still names this token. A holder that released and
 * exited between the owner read and the liveness probe no longer does.
 */
function isStillOwnedBy(
  fileSystem: WorkspaceMutationLockFileSystem,
  ownerPath: string,
  token: string,
): boolean {
  let record: LockRecord | null = null;
  try {
    record = readLockRecord(fileSystem.readFileSync(ownerPath));
  } catch {
    // An owner record that cannot be read proves nothing about the holder.
  }
  return record?.token === token;
}

/** Remove a claim its claimer left behind. Best effort: a later try repeats it. */
function removeAbandonedClaim(
  fileSystem: WorkspaceMutationLockFileSystem,
  claim: string,
  now: () => number,
): void {
  try {
    const age = now() - (fileSystem.mtimeMs?.(claim) as number);
    // An unknown age is not a number and never passes the bound.
    if (!(age > STALE_RECLAIM_CLAIM_MS)) return;
    try {
      fileSystem.rmdirSync(claim);
    } catch {
      // Without it the claim stays, like any claim that cannot be removed.
      (fileSystem.removeTreeSync as (target: string) => void)(claim);
    }
  } catch {
    // Released or removed by another writer meanwhile.
  }
}

/**
 * Take the exclusive claim to reclaim or clean the lock at `target`. Creating
 * the claim directory is the sole authority. A claim another writer holds is
 * refused; an abandoned one is removed for the next try.
 */
export function claimLockReclaim(
  target: string,
  fileSystem: WorkspaceMutationLockFileSystem = NODE_FILE_SYSTEM,
  now: () => number = Date.now,
): (() => void) | undefined {
  const claim = `${target}${RECLAIM_CLAIM_SUFFIX}`;
  const result = retryTransientFilesystemOperation(() =>
    fileSystem.mkdirSync(claim),
  );
  if (!result.ok) {
    if (errorCode(result.error) !== "EEXIST") {
      throw new WorkspaceMutationLockError(
        `failed to claim the reclaim of the workspace mutation lock at ${claim}: ${errorDetail(result.error)}`,
      );
    }
    removeAbandonedClaim(fileSystem, claim, now);
    return undefined;
  }
  return () => {
    // A claim that cannot be removed is abandoned and ages out.
    retryTransientFilesystemOperation(() => fileSystem.rmdirSync(claim));
  };
}

/**
 * Move a dead holder's lock directory aside atomically, confirm the moved
 * owner is still that dead holder, then delete it. The caller holds the
 * reclaim claim and has just read the dead holder's record under it, so no
 * other lock can be at the path: writers cannot create an existing directory,
 * the dead holder cannot act, and other reclaimers wait for the claim. A moved
 * record that differs is therefore an anomaly and fails closed.
 */
function moveAndRemoveDeadLock(
  fileSystem: WorkspaceMutationLockFileSystem,
  target: string,
  holder: LockRecord,
  token: string,
): boolean {
  // The caller reclaims only through a filesystem that can rename.
  const rename = fileSystem.renameSync as NonNullable<
    WorkspaceMutationLockFileSystem["renameSync"]
  >;
  const tombstone = `${target}.reclaimed-${token}`;
  try {
    rename(target, tombstone);
  } catch (error) {
    const code = errorCode(error);
    if (code === "ENOENT" || code === "EEXIST" || code === "ENOTEMPTY")
      return false;
    throw new WorkspaceMutationLockError(
      `failed to reclaim workspace mutation lock at ${target} from dead pid ${holder.pid}: ${errorDetail(error)}`,
    );
  }
  const tombstoneOwner = path.join(tombstone, OWNER_FILE);
  if (!isStillOwnedBy(fileSystem, tombstoneOwner, holder.token)) {
    throw new OperationError(
      "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      `workspace mutation lock at ${target} changed owner while it was reclaimed from dead pid ${holder.pid}. Quiesce all Kibi and source-mutating writers, then verify ${target} and ${tombstone} before removing either`,
      false,
    );
  }
  removeLockOwner(fileSystem, tombstone, tombstoneOwner, true);
  removeLockDirectory(fileSystem, tombstone);
  return true;
}

/**
 * Reclaim a dead holder's lock under the exclusive claim. False when another
 * writer holds the claim or the lock no longer names that holder; the caller
 * then waits and observes the lock again.
 */
function reclaimDeadLock(
  fileSystem: WorkspaceMutationLockFileSystem,
  target: string,
  holder: LockRecord,
  token: string,
  now: () => number,
): boolean {
  const release = claimLockReclaim(target, fileSystem, now);
  if (release === undefined) return false;
  try {
    const ownerPath = path.join(target, OWNER_FILE);
    return (
      isStillOwnedBy(fileSystem, ownerPath, holder.token) &&
      moveAndRemoveDeadLock(fileSystem, target, holder, token)
    );
  } finally {
    release();
  }
}

function defaultIsProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // process.kill throws only errno errors; only ESRCH proves the pid gone,
    // and EPERM proves it exists under another user.
    const { code } = error as NodeJS.ErrnoException;
    if (code === "ESRCH") return false;
    if (code === "EPERM") return true;
    throw error;
  }
}

/**
 * Write the owner record into the lock directory this writer just created.
 * With a rename, the record is written aside and moved into place, so another
 * writer never reads a half-written owner file.
 */
function publishLockOwner(
  fileSystem: WorkspaceMutationLockFileSystem,
  ownerPath: string,
  stagedPath: string,
  payload: string,
): void {
  const rename = fileSystem.renameSync;
  const written = rename === undefined ? ownerPath : stagedPath;
  const writeResult = retryTransientFilesystemOperation(
    () =>
      fileSystem.writeFileSync(written, payload, {
        encoding: "utf8",
        flag: "wx",
      }),
    () => {
      try {
        fileSystem.readFileSync(written);
        return false;
      } catch (probeError) {
        return errorCode(probeError) === "ENOENT";
      }
    },
  );
  if (!writeResult.ok) throw writeResult.error;
  if (rename === undefined) return;

  const renameResult = retryTransientFilesystemOperation(() =>
    rename(stagedPath, ownerPath),
  );
  if (!renameResult.ok) throw renameResult.error;
}

async function defaultSleep(ms: number): Promise<void> {
  await new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

export interface WorkspaceMutationLockHandle {
  /**
   * Remove this handle's validated owner metadata and then its empty lock
   * directory. Transient cleanup errors are retried; exhausted or permanent
   * failures leave the lock fail-closed and may require verified manual
   * cleanup. Successful release is idempotent, and a stale handle never
   * removes a different owner token.
   */
  readonly release: () => void;
  /** Dead holders this acquisition reclaimed the lock from, oldest first. */
  readonly reclaimed?: readonly WorkspaceMutationLockReclaim[];
}

/**
 * Mark an active workspace mutation lock as requiring explicit recovery (for
 * example, after a failed rollback/compensation) so subsequent writers never
 * auto-reclaim it even after this process exits.
 */
export function markWorkspaceMutationLockRecoveryRequired(
  workspaceRoot: string,
  reason: string,
  lockFileRelative = DEFAULT_LOCK_FILE_RELATIVE,
): void {
  const target = lockPath(workspaceRoot, lockFileRelative);
  try {
    writeFileSync(
      path.join(target, RECOVERY_REQUIRED_MARKER),
      `${JSON.stringify({ pid: process.pid, reason, markedAt: Date.now() })}\n`,
      { flag: "wx" },
    );
  } catch {
    // Best effort: the lock directory remains unreleased regardless.
  }
}

export function releaseWorkspaceMutationLock(
  handle: WorkspaceMutationLockHandle | undefined,
  operationFailure?: { readonly error: unknown },
  committed = false,
): void {
  if (handle === undefined) return;
  try {
    handle.release();
  } catch (releaseError) {
    if (committed) {
      throw new OperationError(
        "SOURCE_MUTATION_LOCK_RELEASE_FAILED",
        `Mutation committed, but workspace source lock release failed: ${errorDetail(releaseError)}; do not retry the mutation until the lock is manually verified and released`,
        false,
      );
    }
    if (operationFailure !== undefined) {
      throw new AggregateError(
        [operationFailure.error, releaseError],
        "Operation failed and workspace mutation lock release failed",
      );
    }
    throw releaseError;
  }
}

/**
 * Classify the failure of an operation whose authoritative commit already
 * happened. Typed operation errors keep their code and retryability; generic
 * failures are wrapped immediately as non-retryable so callers never read a
 * committed mutation as an invitation to retry.
 */
export function classifySourceMutationFailure(
  operation: string,
  error: unknown,
  committed: boolean,
): unknown {
  if (!committed) return error;
  if (error instanceof OperationError || error instanceof InputError) {
    return error;
  }
  const detail = error instanceof Error ? error.message : String(error);
  return new OperationError(
    "SOURCE_MUTATION_POST_COMMIT_FAILED",
    `${operation} committed, but a postcommit step failed: ${detail}; do not retry the original mutation; inspect the committed snapshot and recovery metadata before repairing`,
    false,
  );
}

/**
 * Acquire the workspace workspace mutation lock without a callback shape, for
 * operations whose lock must span several awaits (source publication,
 * coordinate refresh, canonical re-extraction, and the RDF commit).
 */
export async function acquireWorkspaceMutationLock(
  workspaceRoot: string,
  options: WorkspaceMutationLockOptions = {},
): Promise<WorkspaceMutationLockHandle> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? defaultSleep;
  const fileSystem = options.fileSystem ?? NODE_FILE_SYSTEM;
  const isProcessAlive = options.isProcessAlive ?? defaultIsProcessAlive;

  const target = lockPath(
    workspaceRoot,
    options.lockFileRelative ?? DEFAULT_LOCK_FILE_RELATIVE,
  );
  const ownerPath = path.join(target, OWNER_FILE);
  const token = randomToken();
  const deadline = now() + timeoutMs;

  const parentPath = path.dirname(target);
  const parentResult = retryTransientFilesystemOperation(() =>
    fileSystem.mkdirSync(parentPath, { recursive: true }),
  );
  if (!parentResult.ok) {
    throw new WorkspaceMutationLockError(
      `failed to create workspace mutation lock parent at ${parentPath} after ${parentResult.attempts} attempt(s): ${errorDetail(parentResult.error)}`,
    );
  }

  let acquired = false;
  const reclaimed: WorkspaceMutationLockReclaim[] = [];
  // The last observation of an owned lock, and of a missing owner.
  let lastBlocker: string | undefined;
  let lastMissing: string | undefined;
  while (now() < deadline) {
    const targetResult = retryTransientFilesystemOperation(() => {
      // Directory creation is the sole atomic lock authority.
      fileSystem.mkdirSync(target);
    });
    if (targetResult.ok) {
      acquired = true;
      break;
    }
    if (errorCode(targetResult.error) !== "EEXIST") {
      throw new WorkspaceMutationLockError(
        `failed to acquire workspace mutation lock directory at ${target} after ${targetResult.attempts} attempt(s): ${errorDetail(targetResult.error)}`,
      );
    }
    const observation = observeExistingLock(
      fileSystem,
      target,
      ownerPath,
      isProcessAlive,
    );
    if (observation.kind === "missing") {
      lastMissing = observation.description;
      // A missing owner is usually another holder's mkdir->owner-publish or
      // unlink->rmdir window, however slow its filesystem. Wait for it until
      // the deadline; never reclaim the lock automatically.
      await sleep(RETRY_INTERVAL_MS);
      continue;
    }
    lastBlocker = observation.description;
    const holder = observation.deadHolder;
    const reclaimable =
      holder !== undefined &&
      fileSystem.renameSync !== undefined &&
      options.reclaimDeadHolder?.(holder) === true;
    // A dead pid proves a dead holder only if the lock still names it: it may
    // have released and exited, and another writer may hold the lock now. This
    // reread stays last before the reclaim or refusal.
    if (
      holder !== undefined &&
      !isStillOwnedBy(fileSystem, ownerPath, holder.token)
    ) {
      lastBlocker = "held by a later writer";
      await sleep(RETRY_INTERVAL_MS);
      continue;
    }
    if (reclaimable) {
      lastBlocker = `left by dead pid ${holder.pid} and not yet reclaimed`;
      if (reclaimDeadLock(fileSystem, target, holder, token, now)) {
        reclaimed.push({
          pid: holder.pid,
          token: holder.token,
          acquiredAt: holder.acquiredAt,
          reclaimedAt: now(),
          reclaimedByPid: process.pid,
        });
      } else {
        await sleep(RETRY_INTERVAL_MS);
      }
      continue;
    }
    if (observation.kind !== "live") {
      const refusalDetail =
        holder !== undefined ? options.deadHolderRefusalDetail?.() : undefined;
      const guidance =
        observation.guidance ??
        refusalDetail ??
        "Quiesce all Kibi and source-mutating writers, then run `kibi engine janitor --apply` (or manually verify the owner metadata and remove the lock only after confirming no operation is active)";
      throw new OperationError(
        "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
        `workspace mutation lock at ${target} requires operator recovery: ${observation.description}. ${guidance}`,
        false,
      );
    }
    await sleep(RETRY_INTERVAL_MS);
  }

  if (!acquired) {
    if (lastBlocker === undefined && lastMissing !== undefined) {
      // No owner showed up before the deadline: that is a fail-closed
      // recovery state, not a busy holder.
      throw new OperationError(
        "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
        `workspace mutation lock at ${target} requires operator recovery: ${lastMissing} for the whole acquisition window. Quiesce all Kibi and source-mutating writers, then run \`kibi engine janitor --apply\` (or manually verify the owner metadata and remove the lock only after confirming no operation is active)`,
        false,
      );
    }
    throw new OperationError(
      "SOURCE_MUTATION_LOCK_TIMEOUT",
      `workspace mutation lock is ${lastBlocker ?? "unknown"}; acquisition timed out after ${timeoutMs}ms before this writer could take it; retry once the lock is free to avoid a lost update`,
      true,
    );
  }

  const payload = `${JSON.stringify({
    pid: process.pid,
    token,
    acquiredAt: now(),
  } satisfies LockRecord)}\n`;

  const stagedOwnerPath = `${ownerPath}.${token}.tmp`;
  try {
    publishLockOwner(fileSystem, ownerPath, stagedOwnerPath, payload);
  } catch (error) {
    const cleanupFailures: string[] = [];
    if (fileSystem.renameSync !== undefined) {
      try {
        removeLockOwner(fileSystem, target, stagedOwnerPath, true);
      } catch (cleanupError) {
        cleanupFailures.push(
          `staged owner cleanup: ${errorDetail(cleanupError)}`,
        );
      }
    }
    try {
      removeLockOwner(fileSystem, target, ownerPath, true);
    } catch (cleanupError) {
      cleanupFailures.push(`owner cleanup: ${errorDetail(cleanupError)}`);
    }
    try {
      removeLockDirectory(fileSystem, target);
    } catch (cleanupError) {
      cleanupFailures.push(`directory cleanup: ${errorDetail(cleanupError)}`);
    }

    const cleanupContext =
      cleanupFailures.length === 0
        ? "lock directory cleanup completed"
        : `lock remains fail-closed at ${target}; ${cleanupFailures.join("; ")}`;
    throw new WorkspaceMutationLockError(
      `failed to initialize workspace mutation lock owner at ${ownerPath}: ${errorDetail(error)}; ${cleanupContext}`,
    );
  }

  let ownerRemoved = false;
  let released = false;
  return {
    ...(reclaimed.length > 0 ? { reclaimed } : {}),
    release: () => {
      if (released) return;

      if (!ownerRemoved) {
        const readResult = retryTransientFilesystemOperation(() =>
          fileSystem.readFileSync(ownerPath),
        );
        if (!readResult.ok) {
          throw new WorkspaceMutationLockError(
            `failed to validate workspace mutation lock owner at ${ownerPath} after ${readResult.attempts} attempt(s): ${errorDetail(readResult.error)}; lock remains fail-closed. ${manualCleanupGuidance(target, ownerPath)}`,
          );
        }

        const record = readLockRecord(readResult.value);
        if (record === null) {
          throw new WorkspaceMutationLockError(
            `refused to release workspace mutation lock with corrupt owner metadata at ${ownerPath}; lock remains fail-closed. ${manualCleanupGuidance(target, ownerPath)}`,
          );
        }
        if (record.token !== token) {
          released = true;
          return;
        }

        removeLockOwner(fileSystem, target, ownerPath, false);
        ownerRemoved = true;
      }

      removeLockDirectory(fileSystem, target);
      released = true;
    },
  };
}

/**
 * Run `operation` while holding the workspace mutation lock.
 *
 * Atomic directory creation is the sole lock authority. Owner metadata is
 * release authorization and diagnostics. Every existing target, including a
 * legacy file or a directory with missing/corrupt metadata, blocks or fails
 * closed without mutating the lock path. Release failures propagate so
 * successful work is never reported unlocked.
 */
export async function withWorkspaceMutationLock<T>(
  workspaceRoot: string,
  operation: () => Promise<T>,
  options: WorkspaceMutationLockOptions = {},
): Promise<T> {
  const handle = await acquireWorkspaceMutationLock(workspaceRoot, options);
  let operationFailure: { readonly error: unknown } | undefined;
  try {
    return await operation();
  } catch (error) {
    operationFailure = { error };
    throw error;
  } finally {
    releaseWorkspaceMutationLock(handle, operationFailure);
  }
}
