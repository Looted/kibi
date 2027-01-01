/*
 * Kibi — single-writer workspace engine and framed RPC client.
 *
 * The engine deliberately owns one interactive SWI-Prolog process for one
 * workspace/branch.  CLI and MCP callers only exchange typed envelopes over
 * the local socket; Prolog itself never crosses the process boundary.
 */

import { type ChildProcess, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  constants,
  accessSync,
  chmodSync,
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { OperationError } from "./cli-errors.js";
import { legacyWindowsSidecarPath } from "./engine-legacy-sidecar.js";
import {
  BOUNDED_READ_HELPER_DEFINITION,
  type EngineQueryLimits,
  assertWithinQueryLimits,
  boundedReadGoal,
  normalizeQueryLimits,
  queryLimitsFromEnv,
  settleBoundedRead,
} from "./engine-limits.js";
import { goalCheckFailure } from "./engine-query-guard.js";
import { isConcurrentReadGoal } from "./engine-read-goals.js";
import type {
  EngineAttachmentIdentity,
  EngineCommandV1,
  EngineRequest,
} from "./engine-types.js";
import { getPrologTimeoutMs } from "./env.js";
import { kibiPackageVersions } from "./package-versions.js";
import { writePerformanceTraceEvent } from "./performance-trace.js";
import {
  PROLOG_INTERRUPTED_ERROR,
  PrologProcess,
  PrologProcessTerminatedError,
  resolveKbPlPath,
} from "./prolog.js";
import {
  escapeAtom,
  isCoreModuleGoal,
  parseEntityFromList,
  parseListOfLists,
} from "./prolog/codec.js";
import { BoundedQueryCache } from "./prolog/query-cache.js";
import {
  type EngineRpcMethod,
  type EngineRpcParams,
  type EngineRpcResponse,
  FORWARDED_RPC_METHODS,
} from "./prolog/rpc-protocol.js";
import {
  decideStoreLockTakeover,
  isProcessAlive,
  noteDeadHolderBeforeAttach,
  readRdfLockPid,
  readStoreLockOwner,
  recordStoreLockTakeover,
  retryAttachAfterBreakingStaleLock,
} from "./prolog/store-lock.js";
import { resolveSwipl, swiplIdentity } from "./prolog/swipl-resolver.js";
import { queryEntityChunks } from "./public/operations/discovery-entities.js";
import type { PrologQueryResult } from "./public/operations/runtime-types.js";
import type {
  PrologEntityQueryInput,
  PrologEntityQueryResult,
  PrologSearchQueryInput,
  PrologSearchQueryResult,
} from "./public/operations/runtime-types.js";
import { ReadWriteQueue, type TaskKind } from "./read-write-queue.js";
import {
  isValidBranchName,
  resolveReadBranchAttachment,
} from "./utils/branch-resolver.js";
import {
  branchStorePath,
  ensureBranchStoreManifest,
  unmigratedLegacyStoreRefusal,
} from "./utils/branch-store-locator.js";
import { canonicalFilesystemPath } from "./utils/canonical-path.js";
import { engineSocketKey } from "./utils/engine-socket-key.js";

export type {
  EngineAttachmentIdentity,
  EngineCommandV1,
  EngineRequest,
} from "./engine-types.js";
export {
  EngineQueryLimitError,
  QUERY_LIMIT_EXCEEDED_CODE,
  queryLimitExceededOf,
} from "./engine-limits.js";
export type {
  EngineLimitExceeded,
  EngineQueryLimits,
} from "./engine-limits.js";

/** Request methods whose read-only work may carry per-request limits. */
const READ_LIMITED_METHODS: ReadonlySet<EngineRequest["method"]> = new Set([
  "query",
  "command",
]);

export const ENGINE_PROTOCOL_VERSION = 1;
/** Reads one client keeps in flight on its socket at once. */
export const ENGINE_CLIENT_MAX_IN_FLIGHT_READS = 64;
/** The outcome of a queued request whose connection was lost before it ran. */
const RETRY: unique symbol = Symbol("retry");
export const ENGINE_IDLE_TIMEOUT_MS = 10 * 60 * 1000;
/** Upper bound between two wall-clock idle checks of the engine daemon. */
export const ENGINE_IDLE_CHECK_INTERVAL_MS = 30 * 1000;
/** How long a stopping daemon waits for SWI to halt on stdin EOF. */
export const ENGINE_PROLOG_EXIT_GRACE_MS = 1000;

/**
 * Package versions this engine build carries (KIBI_PACKAGE_VERSIONS when
 * set). The client sends them on every request and the daemon reports its
 * own in the handshake; a daemon with other versions is replaced, never
 * reused.
 */
export function enginePackageVersions(): string {
  return kibiPackageVersions();
}

/** @deprecated The versions at module load; call enginePackageVersions(). */
export const ENGINE_PACKAGE_VERSIONS = kibiPackageVersions();

/**
 * Identity of the SWI-Prolog this process would launch (`<bin>@<version>`).
 * The daemon and every client compare it; a daemon running a different
 * resolved Prolog is replaced, never reused.
 */
export function engineSwiplIdentity(): string {
  return swiplIdentity(resolveSwipl());
}

const ENGINE_QUERY_CACHE_MAX_ENTRIES = 128;
const ENGINE_QUERY_CACHE_MAX_ENTRY_BYTES = 8 * 1024 * 1024;
const ENGINE_FRESHNESS_CACHE_MS = 100;
const ENGINE_PUBLICATION_LOCK_STALE_MS = 5_000;
const ENGINE_WORKSPACE_WATCHDOG_MS = 30_000;

export function requestEngineSignalShutdown(
  shutdown: () => unknown,
): () => void {
  return () => {
    void shutdown();
  };
}

export function readJournalGeneration(branchPath: string): string {
  const currentPath = path.join(branchPath, "CURRENT");
  if (!existsSync(currentPath)) return "";
  return readFileSync(currentPath, "utf8").trim();
}

export function readEngineAttachmentIdentity(
  branchPath: string,
): EngineAttachmentIdentity | null {
  if (!existsSync(branchPath)) return null;
  const stats = statSync(branchPath);
  let resolved = path.resolve(branchPath);
  try {
    resolved = realpathSync(branchPath);
  } catch {
    // The live path may be replaced between stat and realpath.
  }
  return {
    path: resolved,
    generation: readJournalGeneration(branchPath),
    dev: stats.dev,
    ino: stats.ino,
  };
}

export function parseEngineAttachmentIdentity(
  statusJson: string | undefined,
): EngineAttachmentIdentity | null {
  try {
    // A missing status (undefined) fails to parse like any other.
    const decoded = JSON.parse(JSON.parse(statusJson as string)) as Record<
      string,
      unknown
    >;
    if (
      typeof decoded.attachedPath !== "string" ||
      typeof decoded.attachedGeneration !== "string" ||
      typeof decoded.attachedDev !== "number" ||
      typeof decoded.attachedIno !== "number"
    ) {
      return null;
    }
    return {
      path: decoded.attachedPath,
      generation: decoded.attachedGeneration,
      dev: decoded.attachedDev,
      ino: decoded.attachedIno,
    };
  } catch {
    return null;
  }
}

export function engineAttachmentsMatch(
  expected: EngineAttachmentIdentity | null,
  attached: EngineAttachmentIdentity | null,
): boolean {
  if (expected === null || attached === null) return false;
  if (expected.path !== attached.path) return false;
  if (expected.ino !== 0 && attached.ino !== 0) {
    return expected.dev === attached.dev && expected.ino === attached.ino;
  }
  return (
    expected.generation.length > 0 &&
    expected.generation === attached.generation
  );
}

export function formatEngineAttachmentMismatch(
  operation: string,
  expected: EngineAttachmentIdentity | null,
  attached: EngineAttachmentIdentity | null,
): string {
  return [
    `operation=${operation}`,
    `branchStore=${expected?.path ?? "missing"}`,
    `expectedGeneration=${expected?.generation || "missing"}`,
    `attachedPath=${attached?.path ?? "missing"}`,
    `attachedGeneration=${attached?.generation || "missing"}`,
  ].join(" ");
}

function engineIdleTimeoutMs(): number {
  const configured = Number.parseInt(
    String(process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS),
    10,
  );
  return Number.isFinite(configured) && configured >= 100
    ? configured
    : ENGINE_IDLE_TIMEOUT_MS;
}

function engineWorkspaceWatchdogMs(): number {
  const configured = Number.parseInt(
    String(process.env.KIBI_ENGINE_WORKSPACE_WATCHDOG_MS),
    10,
  );
  return Number.isFinite(configured) && configured >= 100
    ? configured
    : ENGINE_WORKSPACE_WATCHDOG_MS;
}

type EngineResponse = {
  readonly id: number;
  readonly ok: boolean;
  readonly result?: unknown;
  readonly error?: string;
  readonly serverPackageVersions?: string;
};

// A promise settles once, and every path that settles a pending request
// first takes it out of the client's map, so no request settles twice.
type PendingRequest = {
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: Error) => void;
};

function quoteProlog(value: string): string {
  return escapeAtom(value);
}

function cacheableEngineGoal(goal: string): boolean {
  if (goal.includes("kb_storage_status")) return false;
  // The daemon cache is deliberately limited to deterministic discovery and
  // graph reads.  Status/freshness reads external files and writes invalidate
  // the entire cache before they can be observed by another client.
  return (
    goal.startsWith("findall(") ||
    goal.startsWith("kb_entity(") ||
    goal.startsWith("kb_entities_by_source(") ||
    goal.startsWith("kb_relationship(")
  );
}

function mutatingEngineGoal(goal: string): boolean {
  return /(?:kb_(?:assert|retract|commit|save|delete|log_)|rdf_transaction|rdf_assert|rdf_retract)/.test(
    goal,
  );
}

/** Read connections the engine opens when KIBI_ENGINE_READ_CONNECTIONS is unset. */
export const ENGINE_DEFAULT_READ_CONNECTIONS = 4;

/**
 * How many Prolog threads answer reads side by side: the environment's
 * KIBI_ENGINE_READ_CONNECTIONS (0 runs every request alone, in order), else
 * the number of cores up to {@link ENGINE_DEFAULT_READ_CONNECTIONS}.
 */
export function engineReadConnections(
  env: NodeJS.ProcessEnv = process.env,
  cores: number = os.availableParallelism(),
): number {
  const configured = Number.parseInt(
    String(env.KIBI_ENGINE_READ_CONNECTIONS),
    10,
  );
  if (Number.isInteger(configured) && configured >= 0 && configured <= 64) {
    return configured;
  }
  return Math.max(1, Math.min(ENGINE_DEFAULT_READ_CONNECTIONS, cores));
}

const READ_COMMAND_KINDS: ReadonlySet<string> = new Set([
  "status",
  "check",
  "entities",
  "search",
  "rpc",
]);

/**
 * Whether a request only reads the store, so the engine may run it beside
 * other reads. Everything else (writes, module loads, lifecycle, and any
 * goal that calls a predicate not known to read) runs alone.
 */
export function engineRequestKind(
  request: Pick<EngineRequest, "method" | "goal" | "command">,
): TaskKind {
  switch (request.method) {
    case "entities":
    case "search":
    case "kbStatus":
    case "status":
      return "read";
    case "command":
      return READ_COMMAND_KINDS.has(String(request.command?.kind))
        ? "read"
        : "write";
    case "query": {
      const goal = request.goal;
      return typeof goal === "string" &&
        !mutatingEngineGoal(goal) &&
        isConcurrentReadGoal(goal)
        ? "read"
        : "write";
    }
    default:
      return "write";
  }
}

function frame(value: unknown): Buffer {
  const payload = Buffer.from(JSON.stringify(value), "utf8");
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(payload.byteLength, 0);
  return Buffer.concat([header, payload]);
}

/**
 * Swallow a write failure for a peer that is already gone.
 *
 * A socket write reports EPIPE/ECONNRESET asynchronously, so a surrounding
 * try/catch cannot see it and Node raises it as an unhandled error. Passing a
 * callback keeps the failure local to this write.
 */
function ignoreWriteFailure(): void {}

function writeSocketFrame(socket: net.Socket, value: unknown): void {
  // A closed peer fails the write through its callback (and its error
  // listener), never through this caller.
  try {
    socket.write(frame(value), ignoreWriteFailure);
  } catch {
    // A client may disconnect while a queued request is finishing. The
    // journal transaction remains authoritative; there is no response to
    // deliver to a closed peer.
  }
}

/**
 * Reassembles length-prefixed frames from socket chunks. Chunks are kept as
 * they arrive and joined once, when the bytes the next frame needs are all
 * there, so a large frame is not copied again for every chunk. The
 * accumulator keeps the chunks it is given; a caller must not reuse them.
 */
export class EngineFrameAccumulator {
  private chunks: Buffer[] = [];
  private buffered = 0;
  /** Bytes the next frame needs: its header, then header plus payload. */
  private needed = 4;

  get bufferedBytes(): number {
    return this.buffered;
  }

  reset(): void {
    this.chunks = [];
    this.buffered = 0;
    this.needed = 4;
  }

  push(chunk: Buffer, onFrame: (value: unknown) => void): void {
    this.chunks.push(chunk);
    this.buffered += chunk.byteLength;
    if (this.buffered < this.needed) return;
    const rest = parseFrames(
      this.chunks.length === 1 ? chunk : Buffer.concat(this.chunks),
      onFrame,
    );
    // An empty rest would still hold the joined frame in memory.
    this.chunks = rest.byteLength === 0 ? [] : [rest];
    this.buffered = rest.byteLength;
    this.needed = rest.byteLength < 4 ? 4 : 4 + rest.readUInt32BE(0);
  }
}

function parseFrames(
  buffer: Buffer<ArrayBufferLike>,
  onFrame: (value: unknown) => void,
): Buffer {
  let cursor = 0;
  while (buffer.byteLength - cursor >= 4) {
    const length = buffer.readUInt32BE(cursor);
    if (length > 64 * 1024 * 1024) {
      throw new Error("Kibi engine frame exceeds 64 MiB limit");
    }
    if (buffer.byteLength - cursor - 4 < length) break;
    const payload = buffer.subarray(cursor + 4, cursor + 4 + length);
    onFrame(JSON.parse(payload.toString("utf8")) as unknown);
    cursor += 4 + length;
  }
  return buffer.subarray(cursor);
}

/**
 * The socket directory every Kibi process for one user must agree on. Linux
 * hosts and agent harnesses often give their children a private TMPDIR, so
 * following it there would hide an engine from the CLI, git hooks and other
 * hosts that share its branch store (they then see only `store_locked`).
 * Linux therefore uses /tmp unless KIBI_RUNTIME_DIR or XDG_RUNTIME_DIR names
 * a directory. macOS keeps its per-user TMPDIR, which launchd sets for every
 * process of the user.
 */
function defaultRuntimeDirectory(): string {
  return path.join(
    process.platform === "linux" ? "/tmp" : os.tmpdir(),
    "kibi-runtime",
  );
}

let cachedRuntimeDirectory: Readonly<{
  readonly platform: NodeJS.Platform;
  readonly configured: string;
  readonly directory: string;
  readonly euid: number;
}> | null = null;

/**
 * The configured path must still be, itself and not through a link, the
 * private directory that was accepted: one that was deleted, replaced,
 * opened up, swapped for a symbolic link or no longer writable is checked
 * again in full.
 */
function isCachedRuntimeDirectoryValid(
  configured: string,
  directory: string,
  euid: number,
): boolean {
  const named = lstatSync(configured, { throwIfNoEntry: false });
  const accepted = lstatSync(directory, { throwIfNoEntry: false });
  return (
    named?.isDirectory() === true &&
    named.uid === euid &&
    (named.mode & 0o077) === 0 &&
    named.dev === accepted?.dev &&
    named.ino === accepted.ino &&
    canWriteInto(directory)
  );
}

/**
 * Whether this process may still create files in `directory`, asked without
 * creating one: a remembered directory is asked on every socket lookup.
 */
function canWriteInto(directory: string): boolean {
  let writable = false;
  try {
    accessSync(directory, constants.W_OK | constants.X_OK);
    writable = true;
  } catch {
    // Refused: the directory is chosen again, as it was the first time.
  }
  return writable;
}

export function runtimeDirectory(): string {
  const configured =
    process.env.KIBI_RUNTIME_DIR ??
    process.env.XDG_RUNTIME_DIR ??
    defaultRuntimeDirectory();
  // Windows named pipes have no Unix socket pathname budget. Preserve its
  // filesystem location policy for the associated pid files.
  if (process.platform === "win32") {
    for (const candidate of [
      configured,
      path.join(os.tmpdir(), "kibi-runtime"),
    ]) {
      try {
        mkdirSync(candidate, { recursive: true, mode: 0o700 });
        const probe = path.join(candidate, `.kibi-write-${process.pid}`);
        closeSync(openSync(probe, "wx", 0o600));
        unlinkSync(probe);
        return candidate;
      } catch {
        // Try the existing system-temp fallback.
      }
    }
    throw new Error(
      "Unable to create a writable Kibi engine runtime directory",
    );
  }
  const euid = process.geteuid?.();
  if (euid === undefined)
    throw new Error("Kibi engine runtime euid unavailable");
  if (
    cachedRuntimeDirectory !== null &&
    cachedRuntimeDirectory.platform === process.platform &&
    cachedRuntimeDirectory.configured === configured &&
    cachedRuntimeDirectory.euid === euid &&
    isCachedRuntimeDirectoryValid(
      configured,
      cachedRuntimeDirectory.directory,
      cachedRuntimeDirectory.euid,
    )
  ) {
    return cachedRuntimeDirectory.directory;
  }
  let configuredIdentity: string;
  try {
    configuredIdentity = canonicalFilesystemPath(configured);
  } catch {
    // An inaccessible or dangling configured path remains a distinct identity;
    // it is never accepted as the socket directory below.
    configuredIdentity = path.resolve(configured);
  }
  const configuredKey = createHash("sha256")
    .update(configuredIdentity)
    .digest("hex")
    .slice(0, 32);
  const candidates = [
    configured,
    path.join("/tmp", `kb-${euid}-${configuredKey}`),
  ];
  const maximumBytes = process.platform === "linux" ? 107 : 103;
  const socketName = `kibi-${"0".repeat(32)}.sock`;
  for (const candidate of candidates) {
    const rejection = runtimeDirectoryRejection(
      candidate,
      euid,
      socketName,
      maximumBytes,
    );
    if (typeof rejection === "object") {
      if (candidate === configured) {
        cachedRuntimeDirectory = {
          platform: process.platform,
          configured,
          directory: rejection.directory,
          euid,
        };
      }
      return rejection.directory;
    }
    if (candidate === process.env.KIBI_RUNTIME_DIR)
      warnRuntimeDirectoryIgnored(candidate, rejection);
  }
  throw new Error("Unable to create a writable Kibi engine runtime directory");
}

/**
 * The canonical runtime directory when `candidate` can hold the engine socket,
 * else why it cannot.
 */
function runtimeDirectoryRejection(
  candidate: string,
  euid: number,
  socketName: string,
  maximumBytes: number,
): { directory: string } | string {
  try {
    try {
      if (lstatSync(candidate).isSymbolicLink()) return "it is a symbolic link";
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    mkdirSync(candidate, { recursive: true, mode: 0o700 });
    const directory = lstatSync(candidate);
    if (!directory.isDirectory()) return "it is not a directory";
    if (directory.uid !== euid)
      return `it is owned by uid ${directory.uid}, not by the current user (uid ${euid})`;
    if ((directory.mode & 0o077) !== 0)
      return `its mode is ${(directory.mode & 0o777).toString(8).padStart(4, "0")}; it must be private to its owner (chmod 700)`;
    const canonical = canonicalFilesystemPath(candidate);
    if (Buffer.byteLength(path.join(canonical, socketName)) > maximumBytes)
      return `its path is too long for a Unix socket (at most ${maximumBytes - socketName.length - 1} bytes)`;
    // XDG_RUNTIME_DIR can exist but be mounted read-only (for example in a
    // constrained container). Probe the directory before using it for the
    // socket, start lock, and pid files so auto-start fails over cleanly.
    const probe = path.join(canonical, `.kibi-write-${randomUUID()}`);
    closeSync(openSync(probe, "wx", 0o600));
    unlinkSync(probe);
    return { directory: canonical };
  } catch (error) {
    return `it is not usable (${(error as Error).message})`;
  }
}

const warnedRuntimeDirectories = new Set<string>();

/**
 * Processes that disagree on the runtime directory cannot reach each other's
 * engine, so an explicit KIBI_RUNTIME_DIR that Kibi cannot use is reported
 * (once per process) instead of being replaced silently.
 */
function warnRuntimeDirectoryIgnored(directory: string, reason: string): void {
  if (warnedRuntimeDirectories.has(directory)) return;
  warnedRuntimeDirectories.add(directory);
  process.stderr.write(
    `kibi: ignoring KIBI_RUNTIME_DIR=${directory} because ${reason}; using a private directory under /tmp instead.\n`,
  );
}

/**
 * Windows flushes a file only through a handle opened for writing; a
 * read-only handle fails fsync with EPERM.
 */
function fsyncFile(filePath: string, platform: NodeJS.Platform): void {
  const descriptor = openSync(filePath, platform === "win32" ? "r+" : "r");
  try {
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

function fsyncPath(filePath: string, platform: NodeJS.Platform): void {
  if (existsSync(filePath)) fsyncFile(filePath, platform);
}

/** Fsync every journal file below `directory`; its directories, leaves first. */
function fsyncJournalTree(
  directory: string,
  platform: NodeJS.Platform,
): string[] {
  const directories: string[] = [];
  // Every file is synced before the barrier returns, so the order the
  // directory lists them in does not matter; a directory still follows the
  // directories below it.
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory())
      directories.push(...fsyncJournalTree(entryPath, platform));
    else if (entry.isFile() && entry.name !== "lock") {
      fsyncFile(entryPath, platform);
    }
  }
  directories.push(directory);
  return directories;
}

/**
 * Cross the kernel durability boundary before a journaled mutation is
 * acknowledged. SWI flushes completed RDF transaction records to its journal
 * stream; fsyncing the journal and atomic CURRENT pointer makes that flush
 * survive a host crash as well as a process crash.
 */
export function fsyncJournaledBranchStore(
  branchPath: string,
  platform: NodeJS.Platform = process.platform,
): void {
  const rdfRoot = path.join(branchPath, "rdf");
  const directories = existsSync(rdfRoot)
    ? fsyncJournalTree(rdfRoot, platform)
    : [];
  for (const metadata of ["CURRENT", "storage.json", "kb.rdf"]) {
    fsyncPath(path.join(branchPath, metadata), platform);
  }
  // Publish directory entries from the leaves upward, ending at the branch
  // directory that owns CURRENT and the storage marker.
  if (platform !== "win32") {
    for (const directory of directories) fsyncFile(directory, platform);
    fsyncPath(branchPath, platform);
  }
}

export function engineSocketPath(
  workspaceRoot: string,
  branch: string,
): string {
  const key = engineSocketKey(canonicalFilesystemPath(workspaceRoot), branch);
  if (process.platform === "win32") {
    return `\\\\.\\pipe\\kibi-${key}`;
  }
  return path.join(runtimeDirectory(), `kibi-${key}.sock`);
}

const WINDOWS_PIPE_PREFIX = "\\\\.\\pipe\\";

/**
 * Create the private directory an engine socket is bound in. A Windows named
 * pipe has no directory to create.
 */
export function ensureEngineSocketDirectory(
  socketPath: string,
  mkdir: typeof mkdirSync = mkdirSync,
): void {
  if (socketPath.startsWith(WINDOWS_PIPE_PREFIX)) return;
  mkdir(path.dirname(socketPath), { recursive: true, mode: 0o700 });
}

/**
 * A file that sits beside the engine socket, such as its start diagnostic.
 * A Windows named pipe lives in the pipe namespace, where no file can be
 * written, so its files go to the runtime directory under the pipe's name.
 */
export function engineSidecarPath(socketPath: string, suffix: string): string {
  if (socketPath.startsWith(WINDOWS_PIPE_PREFIX)) {
    return path.join(
      runtimeDirectory(),
      `${socketPath.slice(WINDOWS_PIPE_PREFIX.length)}${suffix}`,
    );
  }
  return `${socketPath}${suffix}`;
}

export function enginePidPath(workspaceRoot: string, branch: string): string {
  return engineSidecarPath(engineSocketPath(workspaceRoot, branch), ".pid");
}

export function engineStartLockPath(
  workspaceRoot: string,
  branch: string,
): string {
  return engineSidecarPath(
    engineSocketPath(workspaceRoot, branch),
    ".start.lock",
  );
}

/**
 * A generation publisher holds this lease from the existing daemon shutdown
 * through the atomic branch-store cutover. Engine clients honor the lease so
 * another process cannot auto-start a writer in the stop-to-publish gap.
 */
export function enginePublicationLockPath(
  workspaceRoot: string,
  branch: string,
): string {
  return engineSidecarPath(
    engineSocketPath(workspaceRoot, branch),
    ".publish.lock",
  );
}

/** Whether the pid stamped in a lock file (`<pid>:<created>`) still runs. */
function lockHolderAlive(lockPath: string): boolean {
  let pid = Number.NaN;
  try {
    pid = Number.parseInt(String(readFileSync(lockPath)), 10);
  } catch {}
  // pid 1 is never a Kibi publisher; it only marks a corrupt stamp.
  return pid > 1 && isProcessAlive(pid);
}

function clearStalePublicationLock(lockPath: string): boolean {
  try {
    const age = Date.now() - statSync(lockPath).mtimeMs;
    if (age <= ENGINE_PUBLICATION_LOCK_STALE_MS) return false;
  } catch {
    return false;
  }
  if (lockHolderAlive(lockPath)) return false;
  try {
    unlinkSync(lockPath);
  } catch {}
  return !existsSync(lockPath);
}

function publicationLockIsActive(lockPath: string): boolean {
  return !clearStalePublicationLock(lockPath) && existsSync(lockPath);
}

export type EnginePublicationLease = Readonly<{
  readonly path: string;
  readonly release: () => void;
}>;

export function acquireEnginePublicationLease(
  workspaceRoot: string,
  branch: string,
): EnginePublicationLease {
  const lockPath = enginePublicationLockPath(workspaceRoot, branch);
  mkdirSync(path.dirname(lockPath), { recursive: true, mode: 0o700 });
  let descriptor: number | null = null;
  try {
    descriptor = openSync(lockPath, "wx", 0o600);
  } catch {
    if (clearStalePublicationLock(lockPath)) {
      try {
        descriptor = openSync(lockPath, "wx", 0o600);
      } catch {
        // Fall through to the stable fail-closed error below.
      }
    }
  }
  if (descriptor === null) {
    throw new Error(
      `Kibi engine publication is already in progress: ${lockPath}`,
    );
  }
  try {
    writeFileSync(descriptor, `${process.pid}:${Date.now()}\n`);
  } catch (error) {
    closeSync(descriptor);
    unlinkSync(lockPath);
    throw error;
  }
  const startLockPath = engineStartLockPath(workspaceRoot, branch);
  const startDescriptor = tryAcquireStartLock(startLockPath);
  if (startDescriptor === null) {
    closeSync(descriptor);
    unlinkSync(lockPath);
    throw new Error(
      `Kibi engine publication cannot acquire the engine start lease: ${startLockPath}`,
    );
  }
  let released = false;
  return {
    path: lockPath,
    release: () => {
      if (released) return;
      released = true;
      try {
        closeSync(descriptor as number);
      } catch {
        // The descriptor may already have been closed during process cleanup.
      }
      releaseStartLock(startLockPath, startDescriptor);
      try {
        unlinkSync(lockPath);
      } catch {
        // A subsequent publisher may have replaced a stale lock after a crash.
      }
    },
  };
}

const ENGINE_DRAIN_TOUCH_INTERVAL_MS = 250;
const ENGINE_DRAIN_TOUCH_FRESH_MS = 1_500;
const ENGINE_START_LOCK_TOUCH_INTERVAL_MS = 1_000;
const ENGINE_STOP_WAIT_MS = 5_000;

/** A request the daemon did not answer within the usual wait. */
class EngineAnswerTimeout extends Error {}
/** The longest a daemon that is still saving is waited for. */
const ENGINE_DRAIN_MAX_WAIT_MS = 60_000;

function touchTimestamp(filePath: string): void {
  try {
    const now = new Date();
    utimesSync(filePath, now, now);
  } catch {
    // Best effort while the lock or pid file is present.
  }
}

function tryAcquireStartLock(lockPath: string): number | null {
  try {
    const descriptor = openSync(lockPath, "wx", 0o600);
    writeFileSync(descriptor, `${process.pid}:${Date.now()}\n`);
    return descriptor;
  } catch {
    // Remove a lock left by a crashed starter, but never steal one from a
    // live process. A short age grace period anchored to mtimeMs (touched
    // every 1 s during daemon boot) avoids racing a slow Node start.
    try {
      const [pidText] = readFileSync(lockPath, "utf8").split(":");
      const age = Date.now() - statSync(lockPath).mtimeMs;
      if (
        age > 5_000 &&
        !isProcessAlive(Number.parseInt(pidText as string, 10))
      )
        unlinkSync(lockPath);
    } catch {
      // The other starter may be publishing/removing the lock right now.
    }
    return null;
  }
}

function releaseStartLock(lockPath: string, descriptor: number): void {
  try {
    closeSync(descriptor);
  } catch {
    // best effort
  }
  try {
    unlinkSync(lockPath);
  } catch {
    // Another starter may already have cleaned the lock.
  }
}

function recoverStaleJournalLock(branchPath: string): void {
  const lockPath = path.join(branchPath, "rdf", "lock");
  // A missing lock reads as no pid.
  const pid = readRdfLockPid(lockPath);
  if (pid === null || pid === process.pid) return;
  let reason: string;
  if (!isProcessAlive(pid)) {
    reason = decideStoreLockTakeover({ pid }).reason;
  } else {
    // A live pid still loses the lock when the lock and its journal were
    // copied in from another workspace: that pid holds the original store,
    // never this copy.
    const journal = readStoreLockOwner(branchPath)?.owner;
    if (journal?.pid !== pid) return;
    const decision = decideStoreLockTakeover(journal, {
      storePath: branchPath,
    });
    if (decision.action !== "break") return;
    reason = decision.reason;
  }
  // Breaking a stale holder's lock is a takeover; record it for kb_status
  // and kibi doctor instead of healing silently.
  recordStoreLockTakeover(branchPath, pid, reason);
  try {
    rmSync(lockPath);
  } catch {
    // Let rdf_attach_db report the lock error if another process wins the
    // race between the liveness probe and removal.
  }
}

/**
 * The Node binary that hosts the daemon. A Node client starts it with its own
 * runtime, so a host that runs Kibi through Node 22+ by absolute path still
 * gets a Node 22+ daemon when an older `node` comes first on PATH. Bun clients
 * (source checkouts, tests) use `node` from PATH, since the daemon is a Node
 * artifact. KIBI_NODE_PATH overrides both.
 */
export function daemonNodePath(
  environment: NodeJS.ProcessEnv = process.env,
): string {
  if (environment.KIBI_NODE_PATH) return environment.KIBI_NODE_PATH;
  // rationale: the tests run under Bun only, so the Node branch never runs.
  // Stryker disable next-line ConditionalExpression,StringLiteral
  return "Bun" in globalThis ? "node" : process.execPath;
}

function daemonEntry(): string {
  const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
  // Packed clients keep the daemon beside engine.js. Source-tree repository
  // tests resolve engine.ts from src/, while the daemon is hosted by the
  // already-built Node artifact in dist/.
  const candidates = [
    path.join(moduleDirectory, "engine-daemon.js"),
    path.join(moduleDirectory, "..", "dist", "engine-daemon.js"),
    // Sandboxed/evaluation hosts may bundle the MCP server into their own
    // dist/ directory while preserving kibi-cli as a staged dependency. Keep
    // the Node daemon external to that bundle so it can resolve its Prolog and
    // codec modules exactly as the published CLI package does.
    path.join(
      moduleDirectory,
      "..",
      "node_modules",
      "@getkibi",
      "cli",
      "dist",
      "engine-daemon.js",
    ),
    path.join(
      moduleDirectory,
      "..",
      "node_modules",
      "kibi-cli",
      "dist",
      "engine-daemon.js",
    ),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    "The Kibi engine is not built. Run `npm run build:cli` before using the CLI engine.",
  );
}

function connectSocket(
  socketPath: string,
  timeoutMs: number,
): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    // A promise settles once, so a late event after the first is ignored.
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`Timed out connecting to Kibi engine at ${socketPath}`));
    }, timeoutMs);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    // Keep a permanent error listener. Some Node versions emit the
    // connection-refused error on the next tick after a timeout destroys the
    // socket; a once-listener can otherwise become an uncaught event during
    // concurrent auto-start attempts. A failed attempt lets its timer run
    // out: destroying an errored socket again is harmless.
    socket.on("error", reject);
  });
}

type SocketProbeResult =
  | { readonly kind: "missing" }
  | { readonly kind: "not_socket" }
  | { readonly kind: "live"; readonly socket: net.Socket }
  | { readonly kind: "dead" }
  | { readonly kind: "unreachable"; readonly error?: unknown };

/**
 * The error name a failed probe connection reports, for the names the
 * callers tell apart. A string `code` is returned as it is, `EACCES`
 * included. Otherwise the errno or the message names `ECONNRESET`,
 * `ECONNREFUSED` or `ENOENT`; anything else, including an errno of `EACCES`
 * and a broken pipe, is `null`. Either way a socket that is neither dead nor
 * missing is left in place and reported as unreachable.
 */
function socketProbeErrno(error: unknown): string | null {
  const { code, errno } = (error ?? {}) as NodeJS.ErrnoException;
  if (typeof code === "string") return code;
  // A broken pipe is a live peer's signal, which isLivePeerSignal reads from
  // the errno: never a dead socket, whatever the message goes on to say.
  if (errno === -32) return null;
  if (errno === -104) return "ECONNRESET";
  if (errno === -111) return "ECONNREFUSED";
  if (errno === -2) return "ENOENT";
  const message = error instanceof Error ? error.message : String(error);
  if (/\bECONNREFUSED\b/i.test(message)) return "ECONNREFUSED";
  if (/\bENOENT\b/i.test(message)) return "ENOENT";
  return null;
}

function isWindowsNamedPipe(socketPath: string): boolean {
  return socketPath.startsWith(WINDOWS_PIPE_PREFIX);
}

function isLivePeerSignal(error: unknown): boolean {
  const code = socketProbeErrno(error);
  if (code === "EPIPE" || code === "ECONNRESET") return true;
  if (Number((error as NodeJS.ErrnoException | null)?.errno) === -32)
    return true;
  const message = error instanceof Error ? error.message : String(error);
  return /\bEPIPE\b|\bECONNRESET\b|broken pipe/i.test(message);
}

async function probeEngineSocket(
  socketPath: string,
  timeoutMs = 150,
): Promise<SocketProbeResult> {
  if (!isWindowsNamedPipe(socketPath)) {
    let stat: ReturnType<typeof lstatSync>;
    try {
      stat = lstatSync(socketPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return { kind: "missing" };
      }
      return { kind: "unreachable", error };
    }
    if (!stat.isSocket()) return { kind: "not_socket" };
  }
  try {
    const socket = await connectSocket(socketPath, timeoutMs);
    return { kind: "live", socket };
  } catch (error) {
    const code = socketProbeErrno(error);
    if (code === "ECONNREFUSED") return { kind: "dead" };
    if (code === "ENOENT") return { kind: "missing" };
    return { kind: "unreachable", error };
  }
}

function readPidFile(pidPath: string): number {
  try {
    return Number.parseInt(String(readFileSync(pidPath)), 10) || 0;
  } catch {
    return 0;
  }
}

function hasFreshDrainTouch(pidPath: string): boolean {
  // A pid file that cannot be read was never touched.
  let touchedAt = Number.NEGATIVE_INFINITY;
  try {
    touchedAt = statSync(pidPath).mtimeMs;
  } catch {}
  return Date.now() - touchedAt <= ENGINE_DRAIN_TOUCH_FRESH_MS;
}

/**
 * How long a client keeps polling after the daemon it spawned exited: long
 * enough for a daemon that lost the start race to another one to see that
 * one listening, far shorter than the whole start timeout.
 */
const DAEMON_EXIT_GRACE_MS = 1000;

/**
 * Why an engine daemon failed to start, as a fixed category for telemetry:
 * the error's own code when it has one (for example `swipl_not_found`),
 * else a category read from the known daemon failures, else
 * `daemon_error`. Never the message itself.
 */
export function engineStartFailureKind(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && /^[A-Za-z0-9_]{1,60}$/.test(code)) {
    return code.toLowerCase();
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/already listening/i.test(message)) return "already_listening";
  if (/store_locked/i.test(message)) return "store_locked";
  if (/journal/i.test(message)) return "journal_unreadable";
  if (/failed to load kibi .*module|module load failed/i.test(message)) {
    return "prolog_module_load_failed";
  }
  if (/failed to attach branch kb/i.test(message))
    return "branch_attach_failed";
  if (/invalid kibi engine branch name/i.test(message)) return "invalid_branch";
  return "daemon_error";
}

/**
 * The diagnostic a daemon that failed to start leaves for its client: one
 * JSON line with the fixed failure kind and the message.
 */
export function engineStartDiagnostic(error: unknown): string {
  return `${JSON.stringify({
    kind: engineStartFailureKind(error),
    message: error instanceof Error ? error.message : String(error),
  })}\n`;
}

/** Reads a daemon diagnostic; plain text (an older daemon) has no kind. */
export function parseEngineStartDiagnostic(text: string): {
  kind: string;
  message: string;
} {
  try {
    const parsed = JSON.parse(text) as { kind?: unknown; message?: unknown };
    if (typeof parsed.kind === "string" && typeof parsed.message === "string") {
      return { kind: parsed.kind, message: parsed.message };
    }
  } catch {
    // Not JSON: the whole text is the message.
  }
  return { kind: engineStartFailureKind(new Error(text)), message: text };
}

async function connectWithRetry(
  socketPath: string,
  timeoutMs: number,
  /**
   * How the daemon this client spawned exited, or null while it runs; absent
   * when this client connects to a daemon it did not spawn.
   */
  daemonExit?: () => string | null,
): Promise<net.Socket> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  let exitedAt: number | undefined;
  while (Date.now() < deadline) {
    const errorPath = engineSidecarPath(socketPath, ".error");
    if (existsSync(errorPath)) {
      let failure: { kind: string; message: string } | null;
      try {
        const diagnostic = readFileSync(errorPath, "utf8").trim();
        failure = diagnostic ? parseEngineStartDiagnostic(diagnostic) : null;
      } catch (error) {
        failure = {
          kind: "diagnostic_unreadable",
          message: error instanceof Error ? error.message : String(error),
        };
      }
      if (failure !== null) {
        throw Object.assign(
          new Error(`Kibi engine failed to start: ${failure.message}`),
          { code: "ENGINE_START_FAILED", startFailure: failure.kind },
        );
      }
    }
    // A daemon that died without a diagnostic never listens: report it
    // instead of waiting out the whole start timeout.
    const exit = daemonExit === undefined ? null : daemonExit();
    if (exit !== null) {
      exitedAt ??= Date.now();
      // rationale: the loop polls every 25 ms, so counting the exact grace
      // millisecond or not only moves the report by one poll
      // Stryker disable next-line EqualityOperator
      if (Date.now() - exitedAt >= DAEMON_EXIT_GRACE_MS) {
        throw Object.assign(
          new Error(
            `Kibi engine exited (${exit}) before it accepted connections at ${socketPath}`,
          ),
          { code: "ENGINE_START_FAILED", startFailure: "daemon_exited" },
        );
      }
    }
    // Avoid creating a refused/ENOENT socket handle on every poll while the
    // daemon is still starting and avoid noisy late socket errors.
    if (process.platform !== "win32" && !existsSync(socketPath)) {
      await new Promise((resolve) => setTimeout(resolve, 25));
      continue;
    }
    try {
      return await connectSocket(socketPath, 250);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  throw Object.assign(
    new Error(
      `Unable to connect to Kibi engine at ${socketPath}: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
    ),
    { code: "ENGINE_CONNECT_TIMEOUT" },
  );
}

/** What a live daemon reports in its handshake. */
export type EngineDaemonIdentity = Readonly<{
  prologIdentity: string | null;
  packageVersions: string | null;
}>;

export type EngineClientOptions = {
  readonly workspaceRoot: string;
  readonly branch: string;
  readonly timeout?: number;
  /** Internal stop-before-publish client may attach while it owns the lease. */
  readonly allowPublicationLock?: boolean;
  /**
   * Bounds for this client's read-only requests. Defaults to
   * KIBI_ENGINE_READ_TIME_LIMIT_MS / KIBI_ENGINE_READ_INFERENCE_LIMIT; null
   * sends none (sync and other maintenance clients).
   */
  readonly readLimits?: EngineQueryLimits | null;
};

/** The entities and total count of an indexed page answer. */
function entityPage(
  result: PrologQueryResult,
  failure: string,
): PrologEntityQueryResult {
  if (!result.success) throw new Error(result.error ?? failure);
  const rows = result.bindings.Rows
    ? parseListOfLists(result.bindings.Rows).map(parseEntityFromList)
    : [];
  // A missing or unreadable count falls back to the rows on the page.
  const count = Number.parseInt(result.bindings.Count as string, 10);
  const consumed = Number.parseInt(result.bindings.Consumed as string, 10);
  return {
    entities: rows,
    count: Number.isFinite(count) ? count : rows.length,
    ...(Number.isFinite(consumed) ? { consumed } : {}),
  };
}

/** PrologPort-compatible client used by CLI and MCP operation runtimes. */
export class EngineClient {
  private readonly workspaceRoot: string;
  private readonly branch: string;
  private readonly timeout: number;
  private readonly allowPublicationLock: boolean;
  private readonly readLimits: EngineQueryLimits | undefined;
  private socket: net.Socket | null = null;
  private daemon: ChildProcess | null = null;
  private readonly frameAccumulator = new EngineFrameAccumulator();
  private requestId = 0;
  private pending = new Map<number, PendingRequest>();
  /**
   * Orders the requests of this client: reads go out beside each other, a
   * write alone and after the requests before it, so concurrent callers see
   * the order they asked in.
   */
  private readonly requestSchedule = new ReadWriteQueue(
    ENGINE_CLIENT_MAX_IN_FLIGHT_READS,
  );
  private requestsInFlight = 0;
  private connecting: { allowSpawn: boolean; done: Promise<void> } | null =
    null;
  /** The connection each failed request was sent on. */
  private readonly failedOn = new WeakMap<Error, net.Socket>();
  private lastResult: PrologQueryResult | null = null;

  constructor(options: EngineClientOptions) {
    if (!isValidBranchName(options.branch)) {
      throw new Error(`Invalid Kibi engine branch name: ${options.branch}`);
    }
    this.workspaceRoot = canonicalFilesystemPath(options.workspaceRoot);
    this.branch = options.branch;
    this.timeout = getPrologTimeoutMs(options.timeout);
    this.allowPublicationLock = options.allowPublicationLock ?? false;
    this.readLimits =
      options.readLimits === undefined
        ? queryLimitsFromEnv()
        : (options.readLimits ?? undefined);
  }

  async start(allowSpawn = true): Promise<void> {
    const wasConnected = this.isRunning();
    if (!wasConnected) {
      const refusal = unmigratedLegacyStoreRefusal(
        this.workspaceRoot,
        this.branch,
      );
      if (refusal !== null) throw new Error(refusal);
    }
    for (let attempt = 0; ; attempt += 1) {
      await this.connect(allowSpawn);
      if (wasConnected || this.socket === null) return;
      try {
        await this.reconcileRuntime();
        await this.reconcileAttachment();
        return;
      } catch (error) {
        // A listener can begin draining after the kernel accepts a connection
        // but before the read-only runtime and attachment handshakes finish:
        // another client replacing the same daemon stops it under this one.
        // Retry those handshakes on a new connection a few times; request()
        // retries an application RPC only when the daemon refused to run it.
        if (
          attempt >= ENGINE_HANDSHAKE_ATTEMPTS - 1 ||
          !allowSpawn ||
          !isDrainingDaemonError(error)
        )
          throw error;
        this.dropSocket();
      }
    }
  }

  /**
   * Close the connection, if there is one, and forget it. A request still
   * waiting on it is rejected here: its close event no longer matches the
   * current connection and would leave it waiting forever.
   */
  private dropSocket(): void {
    this.socket?.destroy();
    this.socket = null;
    const lost = new Error("Kibi engine connection closed");
    for (const pending of this.pending.values()) pending.reject(lost);
    this.pending.clear();
  }

  /**
   * Makes the connection once however many callers need it: a caller that
   * arrives while one is being made waits for it instead of making another
   * that would replace it. Only the connection is shared, never the
   * handshakes after it, which send requests of their own.
   */
  private async connect(allowSpawn: boolean): Promise<void> {
    for (;;) {
      if (this.isRunning()) return;
      const flight = this.connecting;
      if (flight === null) break;
      if (flight.allowSpawn === allowSpawn) return flight.done;
      // A connection made with other spawn rights may or may not leave one.
      await flight.done.catch(() => undefined);
    }
    const done = this.connectOnce(allowSpawn);
    const flight = { allowSpawn, done };
    this.connecting = flight;
    try {
      await done;
    } finally {
      this.connecting = null;
    }
  }

  private async connectOnce(allowSpawn: boolean): Promise<void> {
    const socketPath = engineSocketPath(this.workspaceRoot, this.branch);
    const publicationLockPath = enginePublicationLockPath(
      this.workspaceRoot,
      this.branch,
    );
    if (
      !this.allowPublicationLock &&
      publicationLockIsActive(publicationLockPath)
    ) {
      throw new Error(
        `Kibi engine publication is in progress: ${publicationLockPath}`,
      );
    }
    let socket = existsSync(socketPath)
      ? await connectWithRetry(socketPath, 150).catch(() => null)
      : null;
    if (socket === null) {
      if (!allowSpawn) return;
      socket = await this.startDaemon(socketPath);
    }
    this.socket = socket;
    this.attachSocket(socket);
  }

  /** Connect to the daemon another starter brings up, or start one. */
  private async startDaemon(socketPath: string): Promise<net.Socket> {
    const nodePath = daemonNodePath();
    const entry = daemonEntry();
    const lockPath = engineStartLockPath(this.workspaceRoot, this.branch);
    const pidPath = enginePidPath(this.workspaceRoot, this.branch);
    const startDeadline = Date.now() + this.timeout;
    while (Date.now() < startDeadline) {
      if (existsSync(socketPath)) {
        // The daemon may be replacing a stale socket; retry below.
        const socket = await connectWithRetry(socketPath, 100).catch(
          () => null,
        );
        if (socket !== null) return socket;
      }
      // A starter of the previous release holds the old lock name.
      const legacyLock = legacyWindowsSidecarPath(
        runtimeDirectory,
        this.workspaceRoot,
        this.branch,
        ".start.lock",
      );
      if (publicationLockIsActive(legacyLock)) {
        await new Promise((resolve) => setTimeout(resolve, 25));
        continue;
      }
      // Hold startLockPath before reclaiming any dead socket so a concurrent
      // daemon between bind() and listen() is never disrupted.
      const lock = tryAcquireStartLock(lockPath);
      if (lock !== null) {
        const lockKeepalive = setInterval(
          () => touchTimestamp(lockPath),
          ENGINE_START_LOCK_TOUCH_INTERVAL_MS,
        );
        lockKeepalive.unref();
        let daemonExit: string | null = null;
        try {
          const probe = await probeEngineSocket(socketPath);
          if (probe.kind === "live") {
            return probe.socket;
          }
          if (probe.kind === "not_socket" || probe.kind === "unreachable") {
            throw new Error(
              `Kibi engine socket remains present but is not reachable: ${socketPath}`,
            );
          }
          if (probe.kind === "dead") {
            try {
              rmSync(socketPath);
            } catch {}
            try {
              rmSync(pidPath);
            } catch {}
          } else if (
            // rationale: every other kind returned or took the branch above,
            // so only "missing" can reach this condition
            // Stryker disable next-line ConditionalExpression
            probe.kind === "missing" &&
            (await this.waitForDrainOrCleanStalePid({
              holdsPublicationLease: false,
              giveUpAt: startDeadline,
            }))
          ) {
            // A daemon drained, or a successor took over: connect to that
            // successor's socket rather than spawning another writer.
            continue;
          }
          rmSync(engineSidecarPath(socketPath, ".error"), { force: true });
          try {
            const daemon = spawn(
              nodePath,
              [
                entry,
                "--workspace",
                this.workspaceRoot,
                "--branch",
                this.branch,
                "--socket",
                socketPath,
              ],
              {
                detached: true,
                stdio: "ignore",
                env: {
                  ...process.env,
                  KIBI_ENGINE_PROTOCOL: String(ENGINE_PROTOCOL_VERSION),
                  // The daemon reports the versions of the client that
                  // started it, so this client and its own daemon agree even
                  // when the daemon entry is resolved from a bundled host.
                  KIBI_PACKAGE_VERSIONS: enginePackageVersions(),
                },
              },
            );
            // Listen before the spawn settles: a daemon that dies at once
            // can exit right after it spawns.
            daemon.once("exit", (code, signal) => {
              daemonExit = signal ?? `exit code ${code}`;
            });
            await new Promise<void>((resolve, reject) => {
              daemon.once("spawn", resolve);
              daemon.once("error", reject);
            });
            this.daemon = daemon;
          } catch (error) {
            throw new Error(
              `Kibi engine requires Node.js >=18 to host the daemon; failed to start '${nodePath}': ${error instanceof Error ? error.message : String(error)}`,
            );
          }
          this.daemon.unref();
          return await connectWithRetry(
            socketPath,
            this.timeout,
            () => daemonExit,
          );
        } finally {
          clearInterval(lockKeepalive);
          releaseStartLock(lockPath, lock);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Object.assign(
      new Error(
        `Unable to connect to Kibi engine at ${socketPath} while another starter owns ${lockPath}`,
      ),
      { code: "ENGINE_CONNECT_TIMEOUT" },
    );
  }

  private attachSocket(socket: net.Socket): void {
    this.frameAccumulator.reset();
    // An idle connection must not keep its client alive: a host that is done
    // with an MCP server or CLI command lets it exit while the shared daemon
    // keeps serving. request() holds the socket while a reply is pending.
    socket.unref();
    socket.on("data", (chunk: Buffer) => {
      if (this.socket !== socket) return;
      try {
        this.frameAccumulator.push(chunk, (value) =>
          this.handleResponse(value),
        );
      } catch (error) {
        socket.destroy(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    });
    socket.on("close", () => {
      if (this.socket !== socket) return;
      this.socket = null;
      const error = new Error("Kibi engine connection closed");
      for (const pending of this.pending.values()) pending.reject(error);
      this.pending.clear();
    });
    // An error is always followed by close, which clears the map.
    socket.on("error", (error) => {
      if (this.socket !== socket) return;
      for (const pending of this.pending.values()) pending.reject(error);
    });
  }

  private handleResponse(value: unknown): void {
    // A frame without a numeric id matches no pending request.
    const id = (value as { id?: unknown } | null)?.id as number;
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    const response = value as Partial<EngineResponse>;
    if (response.ok) pending.resolve(response.result);
    else
      pending.reject(new Error(response.error ?? "Kibi engine request failed"));
  }

  /**
   * One RPC. A daemon that has begun shutting down refuses it before running
   * it (another client is replacing that daemon), so the request is sent
   * again on a new connection a few times; any other failure, and a
   * lifecycle request, is not retried. When no daemon can be reached for a
   * retry (it is stopping, not being replaced), the refusal is reported.
   */
  private async request<T>(
    request: Omit<EngineRequest, "id">,
    signal?: AbortSignal,
  ): Promise<T> {
    let refusal: Error | undefined;
    for (let attempt = 0; ; attempt += 1) {
      if (refusal) {
        try {
          await this.start();
        } catch {
          throw refusal;
        }
      }
      try {
        return await this.requestOnce<T>(request, signal);
      } catch (error) {
        if (
          attempt >= ENGINE_HANDSHAKE_ATTEMPTS - 1 ||
          signal?.aborted === true ||
          !(error instanceof Error) ||
          error.message !== ENGINE_SHUTTING_DOWN_ERROR ||
          isEngineLifecycleRequest(request as EngineRequest)
        )
          throw error;
        refusal = error;
        // Another request may already have replaced the connection the
        // refusal came from; only that one is dropped.
        if (this.socket === this.failedOn.get(error)) this.dropSocket();
      }
    }
  }

  private async requestOnce<T>(
    request: Omit<EngineRequest, "id">,
    signal?: AbortSignal,
  ): Promise<T> {
    // Connect/reconcile before taking the client queue. Holding the request
    // schedule across start()→reconcileAttachment()→queryStatusJson()
    // deadlocks because that nested status RPC needs the same queue (see
    // command-first clients).
    // A connection lost while this request waited its turn is made again
    // (sharing the reconnection with the other waiting requests) instead of
    // failing, as it would have for a request made after the loss. Only a
    // daemon that is still there, or has been replaced, is reconnected to: a
    // request that was waiting never starts a daemon that has stopped.
    for (let attempt = 0; ; attempt += 1) {
      await this.start(attempt === 0);
      // Frames are written whole and answered by id, so reads share the
      // socket; a write waits for the reads before it and holds back later
      // ones.
      const outcome = await this.requestSchedule.run(
        engineRequestKind(request as EngineRequest),
        async (): Promise<T | typeof RETRY> => {
          const socket = this.socket;
          if (socket === null || socket.destroyed) return RETRY;
          socket.ref();
          this.requestsInFlight += 1;
          try {
            const id = ++this.requestId;
            // Undefined limits drop out of the frame's JSON.
            const limits = READ_LIMITED_METHODS.has(request.method)
              ? { limits: this.readLimits as EngineQueryLimits }
              : {};
            const value = await new Promise<T>((resolve, reject) => {
              this.pending.set(id, {
                resolve: resolve as (value: unknown) => void,
                reject,
              });
              try {
                socket.write(
                  frame({
                    ...request,
                    ...limits,
                    id,
                    protocolVersion: ENGINE_PROTOCOL_VERSION,
                    packageVersions: enginePackageVersions(),
                    prologIdentity: engineSwiplIdentity(),
                    workspaceRoot: this.workspaceRoot,
                    branch: this.branch,
                  } satisfies EngineRequest),
                  ignoreWriteFailure,
                );
              } catch (error) {
                this.pending.delete(id);
                reject(
                  error instanceof Error ? error : new Error(String(error)),
                );
                return;
              }
              if (signal !== undefined) {
                const abort = (): void => {
                  if (!this.pending.delete(id)) return;
                  this.cancel(id);
                  reject(new Error("Kibi engine request cancelled"));
                };
                if (signal.aborted) abort();
                else signal.addEventListener("abort", abort, { once: true });
              }
            });
            // A bounded read stopped at its limit has no answer; never let it
            // pass as an empty or failed lookup.
            assertWithinQueryLimits(value);
            return value;
          } catch (error) {
            if (error instanceof Error) this.failedOn.set(error, socket);
            throw error;
          } finally {
            this.requestsInFlight -= 1;
            // The socket keeps the host alive only while a request waits.
            if (this.requestsInFlight === 0) socket.unref();
          }
        },
      );
      if (outcome !== RETRY) return outcome;
      if (attempt >= ENGINE_HANDSHAKE_ATTEMPTS - 1)
        throw new Error("Kibi engine is not connected");
    }
  }

  async query(goal: string, signal?: AbortSignal): Promise<PrologQueryResult> {
    const result = await this.request<PrologQueryResult>(
      { method: "query", goal },
      signal,
    );
    this.lastResult = result;
    return result;
  }

  /** Execute a versioned, goal-free engine command. Raw query remains private
   * compatibility traffic for the in-process Prolog adapter only. */
  async command<T = PrologQueryResult>(
    command: EngineCommandV1,
    signal?: AbortSignal,
  ): Promise<T> {
    return this.request<T>({ method: "command", command }, signal);
  }

  /**
   * Run one forwarded read-only JSON-RPC method on the daemon's Prolog. No
   * goal text crosses the socket; the daemon refuses any other method.
   */
  async rpc<M extends EngineRpcMethod>(
    method: M,
    params: EngineRpcParams<M>,
  ): Promise<EngineRpcResponse<M>> {
    return this.command<EngineRpcResponse<M>>({
      version: 1,
      kind: "rpc",
      method,
      params,
    });
  }

  async queryBatch(goals: readonly string[]): Promise<PrologQueryResult> {
    const normalized = goals.map((goal) => goal.trim().replace(/\.+\s*$/, ""));
    return this.query(`rdf_transaction((${normalized.join(", ")}))`);
  }

  async queryEntities(
    input: PrologEntityQueryInput,
    signal?: AbortSignal,
  ): Promise<PrologEntityQueryResult> {
    // Full entities carry receipt histories; a caller-sized page (up to 100k
    // rows) is split into bounded engine requests.
    return queryEntityChunks(
      (chunk) => this.queryEntityChunk(chunk, signal),
      input,
    );
  }

  private async queryEntityChunk(
    input: PrologEntityQueryInput,
    signal?: AbortSignal,
  ): Promise<PrologEntityQueryResult> {
    // Undefined filters drop out of the frame's JSON.
    const result = await this.command<PrologQueryResult>(
      {
        version: 1,
        kind: "entities",
        type: input.type,
        id: input.id,
        tags: input.tags,
        sourceFile: input.sourceFile,
        limit: input.limit,
        offset: input.offset,
      } as EngineCommandV1,
      signal,
    );
    return entityPage(result, "Indexed entity query failed");
  }

  async searchEntities(
    input: PrologSearchQueryInput,
    signal?: AbortSignal,
  ): Promise<PrologSearchQueryResult> {
    const result = await this.command<PrologQueryResult>(
      {
        version: 1,
        kind: "search",
        query: input.query,
        type: input.type,
        limit: input.limit,
        offset: input.offset,
      } as EngineCommandV1,
      signal,
    );
    return entityPage(result, "Indexed search candidate query failed");
  }

  /** Best-effort cancellation for a queued request. */
  cancel(requestId: number): void {
    const socket = this.socket;
    if (socket === null || socket.destroyed) return;
    const id = ++this.requestId;
    socket.write(
      frame({
        id,
        method: "cancel",
        cancelOf: requestId,
        protocolVersion: ENGINE_PROTOCOL_VERSION,
        packageVersions: enginePackageVersions(),
        prologIdentity: engineSwiplIdentity(),
        workspaceRoot: this.workspaceRoot,
        branch: this.branch,
      } satisfies EngineRequest),
      ignoreWriteFailure,
    );
  }

  async nextSolution(): Promise<PrologQueryResult | null> {
    const result = this.lastResult;
    this.lastResult = null;
    return result;
  }

  async save(signal?: AbortSignal): Promise<PrologQueryResult> {
    return this.query("kb_save", signal);
  }

  async storageStatus(): Promise<PrologQueryResult> {
    return this.request<PrologQueryResult>({ method: "status" });
  }

  async checkpoint(): Promise<PrologQueryResult> {
    return this.command<PrologQueryResult>({ version: 1, kind: "checkpoint" });
  }

  async queryStatusJson(signal?: AbortSignal): Promise<PrologQueryResult> {
    return this.command<PrologQueryResult>(
      { version: 1, kind: "status" },
      signal,
    );
  }

  async compact(): Promise<PrologQueryResult> {
    return this.command<PrologQueryResult>({ version: 1, kind: "compact" });
  }

  async exportStorage(targetDirectory: string): Promise<PrologQueryResult> {
    return this.request<PrologQueryResult>({
      method: "export",
      targetDirectory,
    });
  }

  invalidateCache(): void {
    this.lastResult = null;
  }

  isRunning(): boolean {
    return this.socket !== null && !this.socket.destroyed;
  }

  private async readAttachedIdentity(): Promise<EngineAttachmentIdentity | null> {
    // A failed status carries no JsonString, which parses as no identity.
    const status = await this.queryStatusJson();
    return parseEngineAttachmentIdentity(status.bindings.JsonString);
  }

  /** The live daemon's handshake: its SWI-Prolog and package versions. */
  private async daemonHandshake(): Promise<EngineDaemonIdentity> {
    // The handshake is the liveness check every connection starts with: the
    // daemon answers it ahead of any query, so no answer within the usual wait
    // means the process is frozen, not busy. Queries themselves are never
    // given a deadline.
    let reply:
      | { prologIdentity?: unknown; packageVersions?: unknown }
      | undefined;
    try {
      reply = await this.requestWithinWait<typeof reply>(
        { method: "handshake" },
        "handshake",
      );
    } catch (error) {
      if (!(error instanceof EngineAnswerTimeout)) throw error;
      // Dropping the connection also rejects the abandoned handshake: left
      // pending, it would hold the client queue and wedge every later request
      // on this client, long after the caller was told the engine is frozen.
      this.dropSocket();
      const pid = readPidFile(enginePidPath(this.workspaceRoot, this.branch));
      throw new OperationError(
        "ENGINE_UNRESPONSIVE",
        `Kibi engine is not responding: it accepted the connection but ${error.message.replace("the engine ", "")}.${pid > 1 ? ` It is running as pid ${pid}.` : ""} It may be frozen: run 'kibi engine stop' (or end that process), then retry.`,
        false,
      );
    }
    return {
      prologIdentity:
        typeof reply?.prologIdentity === "string" ? reply.prologIdentity : null,
      packageVersions:
        typeof reply?.packageVersions === "string"
          ? reply.packageVersions
          : null,
    };
  }

  /**
   * The identity a live daemon reports, without starting one; null when no
   * daemon serves this workspace and branch. The connection is closed again.
   */
  async inspectLiveDaemon(): Promise<EngineDaemonIdentity | null> {
    const wasConnected = this.isRunning();
    await this.connect(false);
    if (!this.isRunning()) return null;
    try {
      return await this.daemonHandshake();
    } finally {
      if (!wasConnected) await this.terminate();
    }
  }

  /** Why the live daemon may not serve this client, or null when it may. */
  private async daemonRuntimeMismatch(): Promise<string | null> {
    const daemon = await this.daemonHandshake();
    const packageVersions = enginePackageVersions();
    if (daemon.packageVersions !== packageVersions)
      return `Kibi engine is running other package versions (${daemon.packageVersions ?? "not reported"}) than this client (${packageVersions})`;
    if (daemon.prologIdentity !== engineSwiplIdentity())
      return `Kibi engine is running a different SWI-Prolog than this client resolved (${engineSwiplIdentity()})`;
    return null;
  }

  /**
   * A live daemon keeps the SWI-Prolog and the package versions it was
   * started with. When this client resolves a different executable or
   * version (KIBI_SWIPL changed, the bundled package was upgraded, a
   * pre-handshake daemon) or carries other package versions (a daemon left
   * by another install, for example one a git hook started), the daemon is
   * stopped and replaced; it is never reused.
   */
  // start() runs both checks only on a fresh connection; the requests made
  // while replacing a daemon find it connected and run neither again.
  private async reconcileRuntime(): Promise<void> {
    if ((await this.daemonRuntimeMismatch()) === null) return;
    // Another Kibi install (a host plugin or hook on a different version) can
    // replace the daemon again as soon as this client has: replace it a few
    // times before concluding that the two will not agree.
    let mismatch: string | null = null;
    for (let attempt = 0; attempt < ENGINE_REPLACE_ATTEMPTS; attempt += 1) {
      await this.shutdownConnectedDaemon();
      await this.connect(true);
      mismatch = await this.daemonRuntimeMismatch();
      if (mismatch === null) return;
    }
    throw new OperationError(
      "ENGINE_RUNTIME_MISMATCH",
      `${mismatch} after replacing it. Another Kibi install in this workspace (an agent plugin or git hook on a different version) keeps restarting the engine; update every Kibi package to the same release (run 'kibi doctor'), then run 'kibi engine stop' and retry`,
      true,
    );
  }

  private async reconcileAttachment(): Promise<void> {
    const livePath = branchStorePath(this.workspaceRoot, this.branch);
    const expected = readEngineAttachmentIdentity(livePath);
    const attached = await this.readAttachedIdentity();
    if (engineAttachmentsMatch(expected, attached)) return;
    await this.shutdownConnectedDaemon();
    await this.connect(true);
    const live = readEngineAttachmentIdentity(livePath);
    const retried = await this.readAttachedIdentity();
    if (!engineAttachmentsMatch(live, retried)) {
      throw new Error(
        `Kibi engine is attached to a stale branch generation: ${formatEngineAttachmentMismatch(
          "attachment-handshake",
          live,
          retried,
        )}`,
      );
    }
  }

  /**
   * A request given up on after the usual stop wait, for the requests a
   * daemon that is alive but not answering (stopped, or wedged) would never
   * reply to. The abandoned request is dropped with its socket by the caller.
   */
  private async requestWithinWait<T>(
    request: Omit<EngineRequest, "id">,
    what: string,
  ): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = this.request<T>(request);
    // The abandoned request may still fail once its socket is destroyed.
    // rationale: the race below also handles the answer's rejection, so
    // dropping this handler changes nothing observable.
    // Stryker disable next-line all
    answer.catch(() => undefined);
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new EngineAnswerTimeout(
              `the engine did not answer the ${what} within ${ENGINE_STOP_WAIT_MS / 1000} seconds`,
            ),
          ),
        ENGINE_STOP_WAIT_MS,
      );
    });
    try {
      return await Promise.race([answer, limit]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async stopRequestWithinWait(): Promise<void> {
    await this.requestWithinWait({ method: "stop" }, "stop request");
  }

  private async shutdownConnectedDaemon(): Promise<void> {
    const socketPath = engineSocketPath(this.workspaceRoot, this.branch);
    let requestError: unknown;
    if (!this.isRunning()) {
      if (existsSync(socketPath)) {
        throw new Error(
          `Kibi engine socket remains present but is not reachable: ${socketPath}`,
        );
      }
      if (!this.daemonProcessAlive()) return;
      // An already-draining daemon can have no listener while its durability
      // save still owns the store. A stop caller must wait for that handoff.
    } else {
      try {
        await this.stopRequestWithinWait();
      } catch (error) {
        requestError = error;
      }
      this.dropSocket();
    }
    const pidPath = enginePidPath(this.workspaceRoot, this.branch);
    // A peer that took the connection, never answered the stop and left no
    // pid file names no process to wait for or end: its stop is not confirmed,
    // and the socket is left as it is.
    if (
      requestError instanceof EngineAnswerTimeout &&
      !(readPidFile(pidPath) > 1)
    )
      throw new OperationError(
        "ENGINE_STOP_TIMEOUT",
        `Could not confirm that the Kibi engine stopped: whatever listens on ${socketPath} did not answer the stop request within ${ENGINE_STOP_WAIT_MS / 1000} seconds, and it left no pid file to name its process. End the process that owns that socket, then retry.`,
        true,
      );
    const startedAt = Date.now();
    const deadline = startedAt + ENGINE_STOP_WAIT_MS;
    const lastDeadline = startedAt + ENGINE_DRAIN_MAX_WAIT_MS;
    let waitedMs = ENGINE_STOP_WAIT_MS;
    while (existsSync(socketPath) || existsSync(pidPath)) {
      const now = Date.now();
      const pid = readPidFile(pidPath);
      if (!(pid > 1 && isProcessAlive(pid)) && (pid > 1 || now >= deadline)) {
        // After a failed stop request (stale pidfile or immediate-close peer
        // with no pidfile), re-probe the socket before unlinking it so a live
        // peer is never falsely declared stopped or unlinked out from under it.
        if (requestError !== undefined && existsSync(socketPath)) {
          const probe = await probeEngineSocket(socketPath);
          if (probe.kind === "live") {
            probe.socket.destroy();
            throw new OperationError(
              "ENGINE_STOP_TIMEOUT",
              `Could not confirm that the Kibi engine stopped: whatever listens on ${socketPath} is still accepting connections (${(requestError as Error).message}). End the process that owns that socket, then retry.`,
              true,
            );
          }
          if (probe.kind !== "dead" && probe.kind !== "missing") break;
        }
        // The daemon is gone and left its files behind (it was killed, or
        // crashed while draining): nothing is left to wait for.
        for (const stale of [socketPath, pidPath]) {
          try {
            rmSync(stale);
          } catch {}
        }
        break;
      }
      // A daemon still saving its store keeps touching its pid file, so a
      // large store may take longer than the usual wait to hand off.
      if (now >= deadline) {
        if (!(hasFreshDrainTouch(pidPath) && now < lastDeadline)) break;
        waitedMs = ENGINE_DRAIN_MAX_WAIT_MS;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    if (existsSync(socketPath) || existsSync(pidPath)) {
      const detail =
        requestError instanceof Error ? `: ${requestError.message}` : "";
      const pid = readPidFile(pidPath);
      throw new OperationError(
        "ENGINE_STOP_TIMEOUT",
        `Kibi engine did not stop within ${waitedMs / 1000} seconds${detail}.${pid > 1 ? ` It is still running as pid ${pid}; end that process, or wait for it to finish saving, then retry.` : ""}`,
        true,
      );
    }
  }

  private async waitForDrainOrCleanStalePid(options: {
    readonly holdsPublicationLease: boolean;
    /** A starter's own deadline: past it, give up instead of waiting on. */
    readonly giveUpAt?: number;
  }): Promise<boolean> {
    const waitedForLegacy = await this.waitForPidFile(
      legacyWindowsSidecarPath(
        runtimeDirectory,
        this.workspaceRoot,
        this.branch,
        ".pid",
      ),
      options,
    );
    const waited = await this.waitForPidFile(
      enginePidPath(this.workspaceRoot, this.branch),
      options,
    );
    return waitedForLegacy || waited;
  }

  private async waitForPidFile(
    pidPath: string,
    options: {
      readonly holdsPublicationLease: boolean;
      readonly giveUpAt?: number;
    },
  ): Promise<boolean> {
    if (!existsSync(pidPath)) return false;
    const deadline = Date.now() + ENGINE_STOP_WAIT_MS;
    let waited = false;
    while (existsSync(pidPath)) {
      // A starter stops waiting once a successor listens: the pid file it
      // sees may already be that successor's.
      if (
        options.giveUpAt !== undefined &&
        existsSync(engineSocketPath(this.workspaceRoot, this.branch))
      )
        return true;
      const pid = readPidFile(pidPath);
      if (pid <= 1 || !isProcessAlive(pid)) {
        try {
          rmSync(pidPath);
        } catch {}
        return waited;
      }
      // A live pid that never touches its file is a recycled pid or a daemon
      // that lost its socket. It is reclaimed only after the full stop wait:
      // a daemon from an older release drains without touching the file, and
      // starting a second writer while it still saves would race its store.
      if (
        Date.now() >= deadline &&
        !hasFreshDrainTouch(pidPath) &&
        !options.holdsPublicationLease
      ) {
        try {
          rmSync(pidPath);
        } catch {}
        // Nothing was stopped: the pid did not name a daemon that drained.
        return false;
      }
      if (Date.now() >= deadline) {
        throw new OperationError(
          "ENGINE_STOP_TIMEOUT",
          `Kibi engine did not stop within 5 seconds. It is still running as pid ${pid}; end that process, or wait for it to finish saving, then retry.`,
          true,
        );
      }
      // rationale: without a deadline the comparison is against undefined,
      // which is never true, so dropping the check changes nothing
      // Stryker disable next-line ConditionalExpression
      if (options.giveUpAt !== undefined && Date.now() >= options.giveUpAt) {
        throw Object.assign(
          new Error(
            `Kibi engine at ${engineSocketPath(this.workspaceRoot, this.branch)} is still draining`,
          ),
          { code: "ENGINE_CONNECT_TIMEOUT" },
        );
      }
      waited = true;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    return true;
  }

  /**
   * Stop a live daemon, reclaim a dead Unix socket (`ECONNREFUSED`) at once
   * under the start lock, fail closed on non-socket files or ambiguous peer
   * errors (`EPIPE`/`ECONNRESET`/`EACCES`), and wait for a draining daemon.
   */
  async stopOrReclaim(
    options: {
      holdsPublicationLease?: boolean;
      allowAlreadyLocked?: boolean;
    } = {},
  ): Promise<boolean> {
    const holdsLease = options.holdsPublicationLease === true;
    const publicationLockPath = enginePublicationLockPath(
      this.workspaceRoot,
      this.branch,
    );
    if (
      !holdsLease &&
      !this.allowPublicationLock &&
      publicationLockIsActive(publicationLockPath)
    ) {
      throw new Error(
        `Kibi engine publication is in progress: ${publicationLockPath}`,
      );
    }
    if (this.isRunning()) {
      await this.shutdownConnectedDaemon();
      return true;
    }

    const socketPath = engineSocketPath(this.workspaceRoot, this.branch);
    const pidPath = enginePidPath(this.workspaceRoot, this.branch);
    const lockPath = engineStartLockPath(this.workspaceRoot, this.branch);
    let lockDescriptor: number | null = null;
    if (!holdsLease && !options.allowAlreadyLocked) {
      const lockDeadline =
        Date.now() + Math.min(this.timeout, ENGINE_STOP_WAIT_MS);
      while (lockDescriptor === null) {
        lockDescriptor = tryAcquireStartLock(lockPath);
        if (lockDescriptor !== null) break;
        if (Date.now() >= lockDeadline) {
          throw new Error(
            `Kibi engine start or shutdown is already in progress: ${lockPath}`,
          );
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }

    try {
      const probe = await probeEngineSocket(socketPath);
      if (probe.kind === "live") {
        this.socket = probe.socket;
        this.attachSocket(probe.socket);
        await this.shutdownConnectedDaemon();
        return true;
      }
      if (probe.kind === "not_socket" || probe.kind === "unreachable") {
        throw new Error(
          `Kibi engine socket remains present but is not reachable: ${socketPath}`,
        );
      }
      if (probe.kind === "dead") {
        try {
          rmSync(socketPath);
        } catch {}
        try {
          rmSync(pidPath);
        } catch {}
        return false;
      }
      return await this.waitForDrainOrCleanStalePid({
        holdsPublicationLease: holdsLease,
      });
    } finally {
      if (lockDescriptor !== null) {
        releaseStartLock(lockPath, lockDescriptor);
      }
    }
  }

  getPid(): number {
    return readPidFile(enginePidPath(this.workspaceRoot, this.branch));
  }

  /** Resolves false when no daemon answered and none was started. */
  async stop(startIfMissing = true): Promise<boolean> {
    if (!startIfMissing) {
      const publicationLockPath = enginePublicationLockPath(
        this.workspaceRoot,
        this.branch,
      );
      if (
        !this.allowPublicationLock &&
        publicationLockIsActive(publicationLockPath)
      ) {
        return false;
      }
      return this.stopOrReclaim();
    }
    try {
      await this.connect(true);
    } catch {
      throw new Error("Unable to start Kibi engine for stop request");
    }
    // A socket left without a listener is refused by the shutdown below.
    // A draining daemon has no listener but still counts as stopped here.
    const found = this.isRunning() || this.daemonProcessAlive();
    await this.shutdownConnectedDaemon();
    return found;
  }

  private daemonProcessAlive(): boolean {
    // getPid() is 0 without a pid file, which never names a live daemon.
    return isProcessAlive(this.getPid());
  }

  async terminate(): Promise<void> {
    // Closing a client connection releases the engine; the daemon remains
    // available for other operations until its idle timeout expires.
    this.socket?.end();
    this.socket?.destroy();
    this.socket = null;
    this.daemon = null;
    this.lastResult = null;
  }
}

export async function ensureJournaledBranchStoreAsync(
  branchPath: string,
): Promise<void> {
  mkdirSync(branchPath, { recursive: true });
  const markerPath = path.join(branchPath, "storage.json");
  const legacyRdf = path.join(branchPath, "kb.rdf");
  const legacyAudit = path.join(branchPath, "audit.log");
  if (
    existsSync(markerPath) &&
    String(readFileSync(markerPath)).includes("kibi.rdf-journal.v1")
  ) {
    const rdfDirectory = path.join(branchPath, "rdf");
    const currentPath = path.join(branchPath, "CURRENT");
    // Restoring acts only on a store missing one half of its generation.
    recoverInterruptedGeneration(branchPath);
    if (existsSync(rdfDirectory) && existsSync(currentPath)) {
      recoverStaleJournalLock(branchPath);
      // The sentinel is deliberately written last during migration. If it is
      // missing after a crash, archive any remaining legacy files and fence
      // old clients before allowing a new engine to attach. Archiving leaves
      // kb.rdf only when it already carries the journal format.
      archiveLegacyFiles(branchPath);
      if (!existsSync(legacyRdf))
        writeFileSync(legacyRdf, "KIBI_STORAGE_FORMAT=kibi.rdf-journal.v1\n", {
          mode: 0o600,
        });
      return;
    }
    // Publication moves the validated generation before archiving the
    // legacy files. If the process dies between those moves, preserve the
    // still-live legacy store and discard only the incomplete publication.
    if (
      existsSync(legacyAudit) ||
      (existsSync(legacyRdf) &&
        !String(readFileSync(legacyRdf)).includes("kibi.rdf-journal.v1"))
    ) {
      rmSync(rdfDirectory, { recursive: true, force: true });
      rmSync(currentPath, { force: true });
      rmSync(markerPath);
    } else {
      throw new Error(
        `Journaled branch store is incomplete at ${branchPath}; restore the immutable legacy/ backup or remove the interrupted generation before retrying`,
      );
    }
  }

  if (!existsSync(legacyRdf) && !existsSync(legacyAudit)) {
    mkdirSync(path.join(branchPath, "rdf"), { recursive: true });
    writeFileSync(
      markerPath,
      '{"format":"kibi.rdf-journal.v1","schemaVersion":1}\n',
      { mode: 0o600 },
    );
    writeFileSync(path.join(branchPath, "CURRENT"), "generation-1:0\n", {
      mode: 0o600,
    });
    writeFileSync(
      path.join(branchPath, "kb.rdf"),
      "KIBI_STORAGE_FORMAT=kibi.rdf-journal.v1\n",
      { mode: 0o600 },
    );
    return;
  }
  if (existsSync(legacyRdf)) {
    if (!/<rdf:RDF(?:\s|>)/.test(String(readFileSync(legacyRdf)))) {
      throw new Error(
        `Legacy Kibi store is corrupt at ${legacyRdf}: expected RDF/XML root`,
      );
    }
  }

  const parent = path.dirname(branchPath);
  const migrationKey = createHash("sha256")
    .update(path.resolve(branchPath))
    .digest("hex")
    .slice(0, 16);
  const staging = path.join(
    parent,
    `.${migrationKey}.migration.${process.pid}.${Date.now()}`,
  );
  mkdirSync(staging, { mode: 0o700 });
  // Production migration runs in the Node daemon. The one-shot branch exists
  // solely for repository tests that import this helper under Bun.
  const underBun =
    // rationale: the tests run under Bun only, so the Node branch never runs.
    // Stryker disable next-line ConditionalExpression,StringLiteral
    typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";
  const testOneShot = process.env.NODE_ENV === "test" && underBun;
  const migrator = new PrologProcess({
    timeout: getPrologTimeoutMs(),
    oneShot: testOneShot,
  });
  try {
    if (!testOneShot) await migrator.start();
    const attachGoal = `kb_attach('${quoteProlog(branchPath)}')`;
    const migrateGoal = `kb_migrate_legacy('${quoteProlog(branchPath)}','${quoteProlog(staging)}')`;
    const migrated = testOneShot
      ? await migrator.query(`(${attachGoal}, ${migrateGoal})`)
      : await (async () => {
          const attach = await migrator.query(attachGoal);
          if (!attach.success)
            throw new Error(attach.error ?? "Failed to attach legacy KB");
          return migrator.query(migrateGoal);
        })();
    if (!migrated.success)
      throw new Error(migrated.error ?? "Legacy KB migration failed");
    fsyncJournaledBranchStore(staging);
  } catch (error) {
    rmSync(staging, { recursive: true });
    throw error;
  } finally {
    await migrator.terminate();
  }

  // Publish the validated generation while the originals are still present.
  // A crash before the marker is moved leaves the legacy branch readable; a
  // crash after it is moved is repaired by the marker branch above.
  for (const file of ["rdf", "storage.json", "CURRENT"]) {
    const source = path.join(staging, file);
    if (!existsSync(source)) continue;
    const target = path.join(branchPath, file);
    rmSync(target, { recursive: true, force: true });
    renameSync(source, target);
  }
  archiveLegacyFiles(branchPath);
  // Older clients must fail closed instead of seeing an empty branch.
  writeFileSync(
    path.join(branchPath, "kb.rdf"),
    "KIBI_STORAGE_FORMAT=kibi.rdf-journal.v1\n",
    { mode: 0o600 },
  );
  fsyncJournaledBranchStore(branchPath);
  rmSync(staging, { recursive: true });
}

function archiveLegacyFiles(branchPath: string): void {
  const legacyDir = path.join(branchPath, "legacy");
  mkdirSync(legacyDir, { recursive: true, mode: 0o700 });
  for (const file of ["kb.rdf", "audit.log"]) {
    const source = path.join(branchPath, file);
    // The journal sentinel stays; only legacy data is archived.
    if (
      !existsSync(source) ||
      String(readFileSync(source)).includes("kibi.rdf-journal.v1")
    )
      continue;
    const destination = path.join(legacyDir, file);
    if (existsSync(destination)) {
      // Never overwrite an immutable backup from an earlier interrupted
      // attempt. Preserve the second copy with an explicit recovery suffix.
      renameSync(
        source,
        path.join(legacyDir, `${file}.recovery.${Date.now()}`),
      );
    } else {
      renameSync(source, destination);
    }
  }
}

function recoverInterruptedGeneration(branchPath: string): void {
  let entries: string[];
  try {
    entries = readdirSync(branchPath);
  } catch {
    return;
  }
  const newest = (prefix: string): string | null => {
    const candidates = entries
      .filter((entry) => entry.startsWith(prefix))
      .sort()
      .reverse();
    const candidate = candidates[0];
    return candidate === undefined ? null : path.join(branchPath, candidate);
  };
  const oldRdf = newest("rdf.old.");
  const oldCurrent = newest("CURRENT.old.");
  const rdfPath = path.join(branchPath, "rdf");
  const currentPath = path.join(branchPath, "CURRENT");

  // If either half of the pointer/database pair is missing, prefer restoring
  // the matching old pair. This prevents a new RDF generation from being
  // opened with the old commit sequence after a crash between renames.
  if (
    (!existsSync(rdfPath) || !existsSync(currentPath)) &&
    oldRdf &&
    oldCurrent
  ) {
    try {
      rmSync(rdfPath, { recursive: true, force: true });
      rmSync(currentPath, { force: true });
      renameSync(oldRdf, rdfPath);
      renameSync(oldCurrent, currentPath);
      return;
    } catch {
      // Fall through to the individual best-effort restores below.
    }
  }
  if (!existsSync(rdfPath) && oldRdf) {
    try {
      renameSync(oldRdf, rdfPath);
    } catch {
      // Leave the actionable incomplete-store error for the caller.
    }
  }
  if (!existsSync(currentPath) && oldCurrent) {
    try {
      renameSync(oldCurrent, currentPath);
    } catch {
      // Leave the actionable incomplete-store error for the caller.
    }
  }
}

/** The refusal a daemon sends once it has begun shutting down. */
const ENGINE_SHUTTING_DOWN_ERROR =
  "Kibi engine is shutting down; request was not executed";

/** Connections a client tries while daemons replace each other under it. */
const ENGINE_HANDSHAKE_ATTEMPTS = 4;

/** Times a client replaces a daemon whose runtime differs before it gives up. */
const ENGINE_REPLACE_ATTEMPTS = 3;

/**
 * Whether a handshake failed because its daemon was draining: the daemon
 * closed the connection, refused the request, or was gone before the write.
 */
function isDrainingDaemonError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (
    error.message === "Kibi engine connection closed" ||
    error.message === ENGINE_SHUTTING_DOWN_ERROR
  )
    return true;
  const code = (error as NodeJS.ErrnoException).code;
  return code === "EPIPE" || code === "ECONNRESET";
}

function isEngineLifecycleRequest(request: EngineRequest): boolean {
  if (
    request.method === "stop" ||
    request.method === "cancel" ||
    request.method === "handshake"
  )
    return true;
  // Only command requests carry a command kind.
  const kind = request.command?.kind;
  return kind === "stop" || kind === "cancel" || kind === "lifecycle";
}

const ENGINE_PRELOADED_MODULES = [
  ["status.pl", "status"],
  ["discovery.pl", "discovery"],
  ["goal_guard.pl", "goal guard"],
] as const;

const USE_MODULE_GOAL = /^use_module\('(?:[^']|'')*'\)$/u;

/**
 * Owns the daemon's interactive SWI session: the attached branch store plus
 * every module loaded into it. An overflow or timeout terminates the SWI
 * child; the next request recycles the session (restart, reattach, reload
 * modules) instead of letting the port degrade into isolated one-shot
 * processes that have lost the attachment and module state.
 */
export class EngineSession {
  private readonly modules: { goal: string; label: string }[] = [];
  private recycling: Promise<boolean> | null = null;

  constructor(
    private readonly prolog: PrologProcess,
    private readonly branchPath: string,
  ) {
    const coreModuleDir = path.dirname(resolveKbPlPath());
    for (const [fileName, label] of ENGINE_PRELOADED_MODULES) {
      const modulePath = path.join(coreModuleDir, fileName);
      this.modules.push({
        goal: `use_module('${quoteProlog(modulePath.replaceAll("\\", "/"))}')`,
        label,
      });
    }
  }

  async boot(): Promise<void> {
    const runSteps = async (
      query: (goal: string) => Promise<PrologQueryResult>,
    ): Promise<void> => {
      try {
        await this.prolog.start();
        // A killed holder never makes kb_attach fail (its OS lock died with it),
        // so a dead-holder takeover must be noted before the attach succeeds.
        const recordTakeover = noteDeadHolderBeforeAttach(this.branchPath);
        const attached = await query(
          `kb_attach('${quoteProlog(this.branchPath)}')`,
        );
        if (attached.success) recordTakeover();
        else {
          // The daemon hosts the branch store for every later request, so a
          // store-locked startup with a provably dead holder is auto-healed here
          // exactly like the CLI runtime path; live holders abort the startup
          // with the holder identity surfaced.
          const recovered = await retryAttachAfterBreakingStaleLock(
            { query },
            this.branchPath,
            attached,
          );
          if (!recovered.success)
            throw new Error(recovered.error ?? "Failed to attach branch KB");
        }
        for (const { goal, label } of this.modules) {
          const loaded = await query(goal);
          if (!loaded.success) {
            throw new Error(
              loaded.error ?? `Failed to load Kibi ${label} module`,
            );
          }
        }
        // Defined once per session, before any read runs: concurrent reads must
        // not race to define it.
        const defined = await query(BOUNDED_READ_HELPER_DEFINITION);
        if (!defined.success) {
          throw new Error(
            defined.error ?? "Failed to define the bounded-read helper",
          );
        }
      } catch (error) {
        // Stop any half-booted child before releasing the exclusive boot gate
        // so queued reads never observe an unattached or partially loaded child.
        await this.prolog.terminate().catch(() => undefined);
        throw error;
      }
    };
    if (typeof this.prolog.withExclusiveBootstrap === "function") {
      await this.prolog.withExclusiveBootstrap(runSteps);
    } else {
      await runSteps((goal) => this.prolog.query(goal));
    }
  }

  /** Remember a successful client module load so a recycle restores it. */
  recordModuleLoad(goal: string, result: PrologQueryResult): void {
    const normalized = goal.trim().replace(/\.+\s*$/u, "");
    if (
      result.success &&
      (USE_MODULE_GOAL.test(normalized) || isCoreModuleGoal(normalized)) &&
      !this.modules.some((module) => module.goal === normalized)
    ) {
      this.modules.push({ goal: normalized, label: "client-loaded" });
    }
  }

  needsRecycle(): boolean {
    return this.prolog.needsRestart();
  }

  /**
   * Stop the goal that runs now by ending the SWI child: SWI cannot cancel
   * a running interactive goal, and a goal nobody waits for would hold the
   * CPU and the request queue until the query timeout. The next request
   * recycles the session.
   */
  interrupt(): Promise<void> {
    return this.prolog.terminate();
  }

  /**
   * Restart a lost interactive session. Returns true when a recycle ran. A
   * failed recycle leaves the process stopped so the next request retries.
   */
  ensureLive(): Promise<boolean> {
    // Several reads can find the session lost at once; one recycles it.
    this.recycling ??= this.recycle().finally(() => {
      this.recycling = null;
    });
    return this.recycling;
  }

  private async recycle(): Promise<boolean> {
    if (!this.prolog.needsRestart()) return false;
    console.error(
      "[KIBI] engine Prolog session was lost (output overflow, timeout, cancellation, or crash); restarting and reattaching the branch store",
    );
    try {
      await this.boot();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Kibi engine failed to recycle its Prolog session: ${message}`,
      );
    }
    return true;
  }
}

/** How long a running engine may take to accept the connection. */
export const ENGINE_SCORE_CONNECT_MS = 250;
/**
 * How long it may take to answer. The first batch also loads the model, which
 * takes about as long as loading it in the asking process would.
 */
export const ENGINE_SCORE_TIMEOUT_MS = 5000;

/** The branch each workspace's score batches were last addressed to. */
const scoreBranches = new Map<string, string>();

/**
 * Where the running engine of this checkout listens. Reading the branch runs
 * git and holds the thread, long enough in a group of batches for connects
 * that already started to miss their time limit, so it is read once and again
 * only when no engine is found there. An engine of the branch left behind
 * scores the same: a batch reads no store.
 */
function scoreAddress(root: string): { branch: string; socketPath: string } {
  const known = scoreBranches.get(root);
  if (known !== undefined) {
    const socketPath = engineSocketPath(root, known);
    if (process.platform === "win32" || existsSync(socketPath))
      return { branch: known, socketPath };
  }
  const attachment = resolveReadBranchAttachment(root);
  if ("error" in attachment) throw new Error(attachment.error);
  const branch = attachment.kbBranch;
  scoreBranches.set(root, branch);
  return { branch, socketPath: engineSocketPath(root, branch) };
}

/**
 * Ask the engine already running for this checkout to score a batch. It never
 * starts one, and rejects when there is none, when it does not answer in time
 * or when it refuses, so that the caller scores the batch itself.
 */
export async function scoreThroughEngine(
  workspaceRoot: string,
  score: unknown,
  timeoutMs = ENGINE_SCORE_TIMEOUT_MS,
): Promise<unknown> {
  const root = canonicalFilesystemPath(workspaceRoot);
  const { branch, socketPath } = scoreAddress(root);
  // A Windows pipe has no file to look for; connecting to none fails at once.
  if (process.platform !== "win32" && !existsSync(socketPath))
    throw new Error("no Kibi engine is running");
  let socket: net.Socket;
  try {
    socket = await connectSocket(socketPath, ENGINE_SCORE_CONNECT_MS);
  } catch (error) {
    // The engine of that branch is gone; the checkout may be on another.
    scoreBranches.delete(root);
    throw error;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<unknown>((resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error("the Kibi engine did not score in time")),
        timeoutMs,
      );
      socket.once("close", () =>
        reject(new Error("the Kibi engine closed the connection")),
      );
      const frames = new EngineFrameAccumulator();
      socket.on("data", (chunk: Buffer) => {
        try {
          frames.push(chunk, (value) => {
            const response = value as {
              ok?: boolean;
              result?: unknown;
              error?: string;
            };
            if (response.ok === true) resolve(response.result);
            else reject(new Error(response.error));
          });
        } catch (error) {
          reject(error);
        }
      });
      socket.write(
        frame({
          id: 1,
          method: "score",
          protocolVersion: ENGINE_PROTOCOL_VERSION,
          packageVersions: enginePackageVersions(),
          workspaceRoot: root,
          branch,
          score,
        }),
      );
    });
  } finally {
    clearTimeout(timer);
    socket.destroy();
  }
}

/**
 * Answers one search reranker batch with the model kept for the daemon. `gone`
 * aborts when nobody waits for the batch any more.
 */
export type EngineScoring = ((
  request: unknown,
  gone?: AbortSignal,
) => Promise<unknown>) & {
  /** Ends what the service started, with the daemon. */
  close?(): void;
};

/** The bundled reranker's scorer process, set up on the first batch. */
async function bundledScoring(): Promise<EngineScoring> {
  const mod = (await import("@getkibi/plugin-search-rerank")) as {
    createScorerHost(options: { timeoutMs: number }): EngineScoring;
  };
  return mod.createScorerHost({ timeoutMs: ENGINE_SCORE_TIMEOUT_MS });
}

/** A request that waits for the store: a score batch is answered as it arrives. */
type QueuedRequest = EngineRequest & {
  readonly method: Exclude<EngineRequest["method"], "score">;
};

/** What a running daemon serves, and so what a request must be addressed to. */
interface ServedIdentity {
  readonly workspaceRoot: string;
  readonly branch: string;
  readonly packageVersions: string;
}

/** Refuses a request made for another protocol, workspace or branch. */
function assertAddressedTo(
  request: EngineRequest,
  served: ServedIdentity,
): void {
  if (request.protocolVersion !== ENGINE_PROTOCOL_VERSION) {
    throw new Error(
      `Kibi engine protocol mismatch: client=${request.protocolVersion ?? "missing"}, server=${ENGINE_PROTOCOL_VERSION}`,
    );
  }
  if (
    canonicalFilesystemPath(String(request.workspaceRoot)) !==
      served.workspaceRoot ||
    request.branch !== served.branch
  ) {
    throw new Error("Kibi engine workspace identity mismatch");
  }
}

function assertSamePackages(
  request: EngineRequest,
  served: ServedIdentity,
): void {
  if (request.packageVersions !== served.packageVersions) {
    throw new Error(
      `Kibi engine package-version mismatch: client=${request.packageVersions ?? "missing"}, server=${served.packageVersions}`,
    );
  }
}

/**
 * Answers score requests with one scoring service, loaded on the first batch.
 * A batch touches no store, so it neither waits for the store's requests nor
 * counts as one to interrupt when its client goes away; the service is told,
 * so that it does not score for nobody.
 */
function createScoreAnswerer(
  served: ServedIdentity,
  load: () => Promise<EngineScoring>,
): ((socket: net.Socket, request: EngineRequest) => Promise<void>) & {
  close(): Promise<void>;
} {
  let scoring: Promise<EngineScoring> | undefined;
  const answer = async (socket: net.Socket, request: EngineRequest) => {
    const serverPackageVersions = served.packageVersions;
    const gone = new AbortController();
    const leave = () => gone.abort();
    socket.once("close", leave);
    try {
      assertAddressedTo(request, served);
      assertSamePackages(request, served);
      scoring ??= load();
      // A load that failed is tried again by the next batch.
      scoring.catch(() => {
        scoring = undefined;
      });
      const result = await (await scoring)(request.score, gone.signal);
      writeSocketFrame(socket, {
        id: request.id,
        ok: true,
        result,
        serverPackageVersions,
      } satisfies EngineResponse);
    } catch (error) {
      writeSocketFrame(socket, {
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        serverPackageVersions,
      } satisfies EngineResponse);
    } finally {
      socket.off("close", leave);
    }
  };
  return Object.assign(answer, {
    async close() {
      // A service that failed to load has nothing to end.
      (await scoring?.catch(() => undefined))?.close?.();
    },
  });
}

export async function runEngineDaemon(requestedOptions: {
  readonly workspaceRoot: string;
  readonly branch: string;
  readonly socketPath: string;
  /** Test seam: bounded Prolog output per query (defaults to 8 MiB). */
  readonly maxOutputBytes?: number;
  /** Test seam: the scoring service (defaults to the bundled reranker's). */
  readonly scoring?: () => Promise<EngineScoring>;
}): Promise<void> {
  if (!isValidBranchName(requestedOptions.branch)) {
    throw new Error(
      `Invalid Kibi engine branch name: ${requestedOptions.branch}`,
    );
  }
  const options = {
    ...requestedOptions,
    workspaceRoot: canonicalFilesystemPath(requestedOptions.workspaceRoot),
  };
  // Never materialize a hashed store beside an unmigrated legacy one.
  const legacyRefusal = unmigratedLegacyStoreRefusal(
    options.workspaceRoot,
    options.branch,
  );
  if (legacyRefusal !== null) throw new Error(legacyRefusal);
  const branchPath = ensureBranchStoreManifest(
    options.workspaceRoot,
    options.branch,
  );
  await ensureJournaledBranchStoreAsync(branchPath);
  const readConnections = engineReadConnections();
  const prolog = new PrologProcess({
    timeout: getPrologTimeoutMs(),
    oneShot: false,
    readConnections,
    // PrologProcess applies its default to a missing bound.
    maxOutputBytes: options.maxOutputBytes as number,
  });
  const session = new EngineSession(prolog, branchPath);
  await session.boot();
  let attachedIdentity = readEngineAttachmentIdentity(branchPath);
  const serverPrologIdentity = engineSwiplIdentity();
  const serverPackageVersions = enginePackageVersions();

  ensureEngineSocketDirectory(options.socketPath);
  {
    const probe = await probeEngineSocket(options.socketPath, 100);
    if (probe.kind === "live") {
      // Keep a permanent error sink. Bun 1.4 can surface write EPIPE from
      // teardown into the caller promise on some CI runners, replacing the
      // intended live-listener error.
      probe.socket.on("error", () => undefined);
      probe.socket.destroy();
      await prolog.terminate().catch(() => undefined);
      throw new Error(
        `A Kibi engine is already listening at ${options.socketPath}`,
      );
    }
    // Bun 1.4 can reject the probe with EPIPE/ECONNRESET against a live unix
    // listener instead of resolving connect.
    // rationale: only an unreachable probe carries an error; every other kind
    // reads undefined, which is never a live peer's signal
    // Stryker disable next-line ConditionalExpression
    if (probe.kind === "unreachable" && isLivePeerSignal(probe.error)) {
      await prolog.terminate().catch(() => undefined);
      throw new Error(
        `A Kibi engine is already listening at ${options.socketPath}`,
      );
    }
    if (probe.kind === "not_socket" || probe.kind === "unreachable") {
      await prolog.terminate().catch(() => undefined);
      throw new Error(
        `Kibi engine socket remains present but is not reachable: ${options.socketPath}`,
      );
    }
    if (probe.kind === "dead") {
      try {
        rmSync(options.socketPath);
      } catch {
        // Missing or unremovable sockets are surfaced by the listen error below.
      }
    }
  }
  writeFileSync(
    enginePidPath(options.workspaceRoot, options.branch),
    `${process.pid}\n`,
    { mode: 0o600 },
  );
  const server = net.createServer();
  // Idle exit compares wall-clock time: a one-shot timer does not advance
  // while the host (a VM, a laptop) is suspended, so a daemon would outlive
  // its idle budget by the whole suspension.
  let lastActivityAt = Date.now();
  let idleWatch: NodeJS.Timeout | null = null;
  // Reads run beside each other on the read connections; every other request
  // waits for them and runs alone.
  const schedule = new ReadWriteQueue(Math.max(1, readConnections));
  let idleCompactionQueued = false;
  const queryCache = new BoundedQueryCache<PrologQueryResult>({
    maxEntries: ENGINE_QUERY_CACHE_MAX_ENTRIES,
    maxEntryBytes: ENGINE_QUERY_CACHE_MAX_ENTRY_BYTES,
    maxTotalBytes: 32 * 1024 * 1024,
    measureBytes: (goal, value) =>
      Buffer.byteLength(goal) + Buffer.byteLength(JSON.stringify(value)),
  });
  const runBoundedRead = async (
    goal: string,
    limits: EngineQueryLimits,
    pooled: boolean,
  ): Promise<PrologQueryResult> => {
    const bounded = boundedReadGoal(goal, limits);
    return settleBoundedRead(
      await (pooled ? prolog.queryRead(bounded) : prolog.query(bounded)),
      limits,
    );
  };
  let freshnessCache: {
    readonly capturedAt: number;
    readonly result: PrologQueryResult;
  } | null = null;
  const clients = new Set<net.Socket>();
  let shuttingDown = false;
  let finishShutdown!: () => void;
  const shutdownFinished = new Promise<void>((resolve) => {
    finishShutdown = resolve;
  });

  const exactBranchStatus = (result: PrologQueryResult): PrologQueryResult => {
    // A failed status carries no JsonString, which fails to parse.
    try {
      const decoded = JSON.parse(
        JSON.parse(result.bindings.JsonString as string),
      ) as Record<string, unknown>;
      decoded.branch = options.branch;
      if (attachedIdentity !== null) {
        decoded.attachedPath = attachedIdentity.path;
        decoded.attachedGeneration = attachedIdentity.generation;
        decoded.attachedDev = attachedIdentity.dev;
        decoded.attachedIno = attachedIdentity.ino;
      }
      return {
        ...result,
        bindings: {
          ...result.bindings,
          JsonString: JSON.stringify(JSON.stringify(decoded)),
        },
      };
    } catch {
      return result;
    }
  };

  // A daemon whose workspace vanished (git worktree remove --force, deleted
  // checkout) can never serve a request again, but it would keep holding the
  // branch-store lock and wedge every later operation behind an opaque
  // "KB locked". Detect the loss and shut down cleanly instead.
  let workspaceMissingStreak = 0;
  const workspaceWatchdog = setInterval(() => {
    if (shuttingDown) return;
    // Two consecutive misses before giving up: a transient blip (slow
    // rename, network mount hiccup) must not stop a healthy daemon.
    if (!existsSync(options.workspaceRoot)) {
      workspaceMissingStreak += 1;
      if (workspaceMissingStreak < 2) return;
      console.error(
        `[KIBI] workspace ${options.workspaceRoot} no longer exists; stopping engine`,
      );
      void shutdown();
      return;
    }
    workspaceMissingStreak = 0;
  }, engineWorkspaceWatchdogMs());
  workspaceWatchdog.unref();

  const scheduleIdleExit = (): void => {
    // Idle work and the idle exit both wait for the last client to leave.
    if (shuttingDown) return;
    if (!idleCompactionQueued) {
      idleCompactionQueued = true;
      schedule
        .run("write", async () => {
          // A lost session is recycled by the next request, not by idle work.
          if (clients.size === 0 && !session.needsRecycle()) {
            await prolog.query("kb_storage_compact_if_needed");
          }
        })
        .catch(() => undefined)
        .finally(() => {
          idleCompactionQueued = false;
        });
    }
    lastActivityAt = Date.now();
    if (idleWatch) return;
    const idleMs = engineIdleTimeoutMs();
    idleWatch = setInterval(
      () => {
        if (
          !shuttingDown &&
          clients.size === 0 &&
          Date.now() - lastActivityAt >= idleMs
        )
          void shutdown();
      },
      Math.min(idleMs, ENGINE_IDLE_CHECK_INTERVAL_MS),
    );
    idleWatch.unref();
  };

  const served: ServedIdentity = {
    workspaceRoot: options.workspaceRoot,
    branch: options.branch,
    packageVersions: serverPackageVersions,
  };
  const answerScore = createScoreAnswerer(
    served,
    options.scoring ?? bundledScoring,
  );

  const handle = async (
    request: QueuedRequest,
    cancelledRequests: Set<number>,
    abandoned: () => boolean,
  ): Promise<unknown> => {
    assertAddressedTo(request, served);
    // A client from another install (other package versions) or one that
    // resolved a different Prolog must not be served by this daemon.
    // Handshake reports both identities and stop must still work so the
    // client can replace the daemon.
    if (request.method !== "handshake" && request.method !== "stop") {
      assertSamePackages(request, served);
      if (request.prologIdentity !== serverPrologIdentity) {
        throw new Error(
          `Kibi engine SWI-Prolog mismatch: client=${request.prologIdentity ?? "missing"}, server=${serverPrologIdentity}`,
        );
      }
    }
    if (!isEngineLifecycleRequest(request) && (await session.ensureLive())) {
      // A recycled session re-read the store; nothing cached from the lost
      // session may be served, and the attachment identity may have moved.
      queryCache.clear();
      freshnessCache = null;
      attachedIdentity = readEngineAttachmentIdentity(branchPath);
    }
    // Read-only work runs inside the request's limits, when it has any.
    const readLimits = normalizeQueryLimits(request.limits);
    // A goal not known to read (see engineRequestKind) runs alone on the
    // main connection, which also holds the per-thread state of writes.
    const runReadOnce = (
      goal: string,
      pooled: boolean,
      bounded: boolean,
    ): Promise<PrologQueryResult> =>
      !bounded || readLimits === undefined
        ? pooled
          ? prolog.queryRead(goal)
          : prolog.query(goal)
        : runBoundedRead(goal, readLimits, pooled);
    // A session lost while other reads ran ends them all. A read that was
    // not the cause (its answer says only that the process ended) runs again
    // once, on the recycled session, unless nobody waits for it.
    const retryingRead = async (
      read: () => Promise<PrologQueryResult>,
    ): Promise<PrologQueryResult> => {
      const first = await read().catch((error: unknown) => error as Error);
      const interrupted =
        first instanceof Error
          ? first instanceof PrologProcessTerminatedError
          : first.error === PROLOG_INTERRUPTED_ERROR;
      if (!interrupted || abandoned()) {
        if (first instanceof Error) throw first;
        return first;
      }
      if (await session.ensureLive()) {
        queryCache.clear();
        freshnessCache = null;
        attachedIdentity = readEngineAttachmentIdentity(branchPath);
      }
      return read();
    };
    const runRead = (
      goal: string,
      pooled = true,
      bounded = true,
    ): Promise<PrologQueryResult> =>
      retryingRead(() => runReadOnce(goal, pooled, bounded));
    switch (request.method) {
      case "entities": {
        const limit = request.limit ?? 100;
        const offset = request.offset ?? 0;
        if (
          !Number.isInteger(limit) ||
          !Number.isInteger(offset) ||
          limit < 0 ||
          offset < 0 ||
          limit > 100_000
        ) {
          throw new Error("entities.limit/offset must be bounded integers");
        }
        const type =
          request.type === undefined
            ? "none"
            : `'${quoteProlog(request.type)}'`;
        const id =
          request.entityId === undefined
            ? "none"
            : `'${quoteProlog(request.entityId)}'`;
        const tags = `[${(request.tags ?? [])
          .map((tag) => `'${quoteProlog(tag)}'`)
          .join(",")}]`;
        const source =
          request.sourceFile === undefined
            ? "none"
            : `'${quoteProlog(request.sourceFile)}'`;
        const result = await runRead(
          `kb_query_entities(${type}, ${id}, ${tags}, ${source}, ${limit}, ${offset}, Rows, Count, Consumed)`,
        );
        if (!result.success && result.limitExceeded === undefined) {
          throw new Error(result.error ?? "Indexed entity query failed");
        }
        return result;
      }
      case "search": {
        const limit = request.limit ?? 10_000;
        const offset = request.offset ?? 0;
        if (
          typeof request.searchQuery !== "string" ||
          request.searchQuery.trim().length === 0
        ) {
          throw new Error("search.searchQuery must be a non-empty string");
        }
        if (
          !Number.isInteger(limit) ||
          !Number.isInteger(offset) ||
          limit < 0 ||
          offset < 0 ||
          limit > 100_000
        ) {
          throw new Error("search.limit/offset must be bounded integers");
        }
        const type =
          request.type === undefined
            ? "none"
            : `'${quoteProlog(request.type)}'`;
        const result = await runRead(
          `kb_search_entities(${type}, '${quoteProlog(request.searchQuery)}', ${limit}, ${offset}, Rows, Count)`,
        );
        if (!result.success && result.limitExceeded === undefined) {
          throw new Error(
            result.error ?? "Indexed search candidate query failed",
          );
        }
        return result;
      }
      case "command": {
        const command = request.command;
        if (command === undefined || command.version !== 1) {
          throw new Error("engine.command must use version 1");
        }
        switch (command.kind) {
          case "rpc": {
            const method = command.method as EngineRpcMethod;
            if (!FORWARDED_RPC_METHODS.has(method)) {
              throw new Error(
                `Kibi engine does not forward the RPC method '${command.method}'; it forwards only read-only methods`,
              );
            }
            return prolog.rpc(method, command.params as never, {
              readOnly: true,
            });
          }
          case "status":
            // Attachment-identity and freshness checks run before client
            // operations start; keep them unbounded while still retrying if a
            // concurrent read recycled the session.
            return exactBranchStatus(
              await runRead("status:kb_status_json(JsonString)", true, false),
            );
          case "checkpoint": {
            queryCache.clear();
            freshnessCache = null;
            const result = await prolog.query("kb_sync_checkpoint");
            if (result.success) fsyncJournaledBranchStore(branchPath);
            return result;
          }
          case "compact": {
            const result = await prolog.query("kb_storage_compact");
            if (result.success) fsyncJournaledBranchStore(branchPath);
            return result;
          }
          case "save": {
            const result = await prolog.query("kb_save");
            if (result.success) fsyncJournaledBranchStore(branchPath);
            return result;
          }
          case "check": {
            if (
              command.rule !== undefined &&
              (typeof command.rule !== "string" ||
                !/^[a-z][a-z0-9_-]*$/.test(command.rule))
            ) {
              throw new Error(
                "engine.check.rule must be a lowercase rule name",
              );
            }
            // Rule selection is intentionally resolved inside the engine. A
            // caller never supplies a Prolog goal over the command boundary.
            const checkGoal =
              command.rule === undefined
                ? "checks:check_all_json(JsonString)"
                : `checks:check_selected_json(['${command.rule}'], JsonString)`;
            return runRead(checkGoal);
          }
          case "certificates": {
            // The bundle travels as data: the engine puts it in, or reads it
            // from, a file of its own, so no goal carries it and no client
            // names a path for the engine to read or write.
            const directory = mkdtempSync(
              path.join(os.tmpdir(), "kibi-certificates-"),
            );
            try {
              const file = path.join(directory, "bundle.json");
              const verify = command.action === "verify";
              if (verify) writeFileSync(file, command.bundle);
              const module = verify ? "certificate_check" : "certificates";
              const loaded = await prolog.query(
                `kb:kb_use_core_module('${module}.pl')`,
              );
              if (!loaded.success) return loaded;
              const predicate = verify
                ? "kb_verify_certificates_file"
                : "kb_write_certificates";
              const answer = await prolog.query(
                `${module}:${predicate}('${quoteProlog(file)}', JsonString)`,
              );
              return !verify && answer.success
                ? { ...answer, bundle: readFileSync(file, "utf8") }
                : answer;
            } finally {
              rmSync(directory, { recursive: true });
            }
          }
          case "relationship": {
            if (!command.type || !command.from || !command.to) {
              throw new Error(
                "engine.relationship requires type, from, and to",
              );
            }
            const type = quoteProlog(command.type);
            const from = quoteProlog(command.from);
            const to = quoteProlog(command.to);
            const goal =
              command.action === "assert"
                ? `kb_assert_relationship('${type}', '${from}', '${to}', [])`
                : `kb_retract_relationship('${type}', '${from}', '${to}')`;
            const result = await prolog.query(goal);
            if (result.success) {
              queryCache.clear();
              freshnessCache = null;
              fsyncJournaledBranchStore(branchPath);
            }
            return result;
          }
          case "persistence": {
            const goal =
              command.action === "checkpoint"
                ? "kb_sync_checkpoint"
                : command.action === "compact"
                  ? "kb_storage_compact"
                  : command.action === "save"
                    ? "kb_save"
                    : command.targetDirectory
                      ? `kb_storage_export('${quoteProlog(command.targetDirectory)}')`
                      : null;
            if (goal === null) {
              throw new Error(
                "engine.persistence.export requires targetDirectory",
              );
            }
            const result = await prolog.query(goal);
            if (result.success) fsyncJournaledBranchStore(branchPath);
            return result;
          }
          case "lifecycle": {
            if (command.action === "stop") {
              setImmediate(() => void shutdown());
              return { stopped: true };
            }
            if (!Number.isInteger(command.requestId)) {
              throw new Error("engine.lifecycle.cancel requires requestId");
            }
            const requestId = command.requestId as number;
            cancelledRequests.add(requestId);
            return { cancelled: requestId };
          }
          case "stop":
            setImmediate(() => void shutdown());
            return { stopped: true };
          case "cancel":
            cancelledRequests.add(command.requestId);
            return { cancelled: command.requestId };
          case "entities": {
            if (
              !Number.isInteger(command.limit) ||
              !Number.isInteger(command.offset) ||
              command.limit < 0 ||
              command.offset < 0 ||
              command.limit > 100_000
            ) {
              throw new Error(
                "engine.entities.limit/offset must be bounded integers",
              );
            }
            const type =
              command.type === undefined
                ? "none"
                : `'${quoteProlog(command.type)}'`;
            const id =
              command.id === undefined
                ? "none"
                : `'${quoteProlog(command.id)}'`;
            const tags = `[${(command.tags ?? []).map((tag) => `'${quoteProlog(tag)}'`).join(",")}]`;
            const source =
              command.sourceFile === undefined
                ? "none"
                : `'${quoteProlog(command.sourceFile)}'`;
            return runRead(
              `kb_query_entities(${type}, ${id}, ${tags}, ${source}, ${command.limit}, ${command.offset}, Rows, Count, Consumed)`,
            );
          }
          case "search": {
            if (!command.query.trim())
              throw new Error("engine.search.query must be non-empty");
            if (
              !Number.isInteger(command.limit) ||
              !Number.isInteger(command.offset) ||
              command.limit < 0 ||
              command.offset < 0 ||
              command.limit > 100_000
            ) {
              throw new Error(
                "engine.search.limit/offset must be bounded integers",
              );
            }
            const type =
              command.type === undefined
                ? "none"
                : `'${quoteProlog(command.type)}'`;
            return runRead(
              `kb_search_entities(${type}, '${quoteProlog(command.query)}', ${command.limit}, ${command.offset}, Rows, Count)`,
            );
          }
          default:
            throw new Error("engine.command kind is unsupported");
        }
      }
      case "kbStatus": {
        // The trace writer records nothing unless timing is enabled.
        const freshnessCacheLookupStartedAt = performance.now();
        if (
          freshnessCache !== null &&
          Date.now() - freshnessCache.capturedAt <= ENGINE_FRESHNESS_CACHE_MS
        ) {
          writePerformanceTraceEvent({
            kind: "engine-freshness-cache-hit",
            durationMs: performance.now() - freshnessCacheLookupStartedAt,
          });
          return freshnessCache.result;
        }
        const result = exactBranchStatus(
          await runRead("status:kb_status_json(JsonString)", true, false),
        );
        if (result.success) {
          freshnessCache = { capturedAt: Date.now(), result };
        }
        return result;
      }
      case "query": {
        if (typeof request.goal !== "string")
          throw new Error("query.goal must be a string");
        if (mutatingEngineGoal(request.goal)) {
          queryCache.clear();
          freshnessCache = null;
        }
        // Only cacheable goals are ever cached.
        const queryCacheLookupStartedAt = performance.now();
        const cached = queryCache.get(request.goal);
        if (cached !== undefined) {
          writePerformanceTraceEvent({
            kind: "engine-query-cache-hit",
            durationMs: performance.now() - queryCacheLookupStartedAt,
          });
          return cached;
        }
        const goal = request.goal;
        const guarded = await retryingRead(() =>
          prolog.checkGoal(goal, engineRequestKind(request) === "read"),
        );
        if (!guarded.success) throw goalCheckFailure(guarded.error);
        // Writes and module loads always run to completion; a limit may
        // only stop a read. The dry-run contradiction preview stages a
        // write in a rolled-back transaction, so it runs to completion too:
        // a limit stopping it mid-transaction would report a verdict the
        // commit never gives.
        const boundable =
          !mutatingEngineGoal(request.goal) &&
          !/\b(?:use_module|kb_use_core_module|consult|load_files|ensure_loaded|kb_preview_upsert_contradiction)\s*\(/.test(
            request.goal,
          );
        const result = boundable
          ? await runRead(request.goal, engineRequestKind(request) === "read")
          : await prolog.query(request.goal);
        session.recordModuleLoad(request.goal, result);
        if (result.success && mutatingEngineGoal(request.goal)) {
          fsyncJournaledBranchStore(branchPath);
        }
        if (result.success && cacheableEngineGoal(request.goal)) {
          queryCache.set(request.goal, result);
        }
        return result;
      }
      case "status":
        // Qualified: kb.pl loads library(http/json), but SWI-Prolog 9.0 does
        // not autoload it into `user`, where its toplevel then waits on a
        // "correct to kb:json_write_dict?" prompt instead of answering. A
        // string binding reaches the client as JSON text; an atom would
        // arrive Prolog-quoted and fail to parse.
        return runRead(
          "kb_storage_status(Status), with_output_to(string(Json), json:json_write_dict(current_output, Status, [width(0)]))",
          true,
          false,
        );
      case "checkpoint": {
        queryCache.clear();
        freshnessCache = null;
        const result = await prolog.query("kb_sync_checkpoint");
        if (result.success) fsyncJournaledBranchStore(branchPath);
        return result;
      }
      case "compact": {
        const result = await prolog.query("kb_storage_compact");
        if (result.success) fsyncJournaledBranchStore(branchPath);
        return result;
      }
      case "export":
        if (typeof request.targetDirectory !== "string")
          throw new Error("export.targetDirectory is required");
        return prolog.query(
          `kb_storage_export('${quoteProlog(request.targetDirectory)}')`,
        );
      case "handshake":
        return {
          prologIdentity: serverPrologIdentity,
          packageVersions: serverPackageVersions,
        };
      case "stop":
        setImmediate(() => void shutdown());
        return { stopped: true };
      case "cancel":
        // The mark is set when the cancel frame arrives, ahead of the
        // queue: a *queued* request on this connection is skipped before
        // handle(), and a running one has its Prolog session stopped. Cancel
        // marks are per-connection. See docs/mcp-reference.md ("Engine
        // cancellation limits").
        return { cancelled: request.cancelOf ?? null };
    }
  };

  const shutdown = async (): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.off("SIGTERM", requestSignalShutdown);
    process.off("SIGINT", requestSignalShutdown);
    // clearInterval ignores a watch that was never scheduled.
    clearInterval(idleWatch as NodeJS.Timeout);
    clearInterval(workspaceWatchdog);
    const pidPath = enginePidPath(options.workspaceRoot, options.branch);
    touchTimestamp(pidPath);
    let drainTouchTimer: NodeJS.Timeout | undefined;
    const scheduleDrainTouch = (): void => {
      drainTouchTimer = setTimeout(() => {
        touchTimestamp(pidPath);
        scheduleDrainTouch();
      }, ENGINE_DRAIN_TOUCH_INTERVAL_MS);
      drainTouchTimer.unref();
    };
    scheduleDrainTouch();
    try {
      // Stop accepting clients before the first asynchronous durability step.
      // Keep the PID published (and touched while draining) until Prolog
      // releases the branch-store lock.
      server.close();
      await answerScore.close();
      // Wait for every request that runs or is queued ahead of this point.
      await schedule.run("write", async () => undefined).catch(() => undefined);
      const saved = session.needsRecycle()
        ? null
        : await prolog.query("kb_save").catch(() => undefined);
      let detached: boolean | undefined = false;
      if (saved?.success) {
        try {
          fsyncJournaledBranchStore(branchPath);
        } catch {
          // Shutdown remains best effort. Request-time writes fail closed if
          // their durability barrier cannot complete.
        }
        // Release the store the way the one-shot path does: kb_detach removes
        // rdf/lock and the ownership journal. A SIGTERM'd SWI process never
        // runs its at_halt cleanup, so skipping this left a dead lock behind
        // on every stop.
        detached = await prolog
          .query("kb_detach")
          .then((result) => result.success)
          .catch(() => undefined);
      }
      // Once kb_detach released the store, nothing in at_halt is needed and the
      // child is signalled at once. Otherwise let SWI halt on stdin EOF (running
      // its at_halt cleanup) for a bounded moment; the wait ends on exit.
      await prolog
        .terminate({ graceMs: detached ? 0 : ENGINE_PROLOG_EXIT_GRACE_MS })
        .catch(() => undefined);
      for (const client of clients) client.destroy();
      // A close callback can remain pending on older Node releases when a
      // client disconnects during `server.close()`. The daemon has already
      // removed its socket/pid and has no useful work left, so do not keep the
      // hosting process alive on that bookkeeping handle.
      server.unref();
    } finally {
      clearTimeout(drainTouchTimer);
    }
    // A pid file naming another process belongs to a successor daemon that
    // reclaimed this one; its socket and pid file are not this daemon's.
    if (readPidFile(pidPath) === process.pid) {
      try {
        rmSync(options.socketPath, { force: true });
        // Last: a vanished pid file has nothing left to remove.
        rmSync(pidPath);
      } catch {
        // best effort cleanup
      }
    }
    // The daemon is a detached host process. Once the SWI child and socket are
    // gone, force the final event-loop exit rather than retaining a stale
    // detached Node process on platform-specific server bookkeeping.
    setTimeout(() => process.exit(0), 50).unref();
    finishShutdown();
  };

  // Detached engines must cross the same durability boundary when a service
  // manager or a test harness terminates them as they do for an RPC stop.
  const requestSignalShutdown = requestEngineSignalShutdown(shutdown);
  process.once("SIGTERM", requestSignalShutdown);
  process.once("SIGINT", requestSignalShutdown);

  // The requests whose handlers run now, and the connections that sent them.
  const running = new Set<{ socket: net.Socket; id: number }>();
  const interruptRunning = (why: string): void => {
    console.error(
      `[KIBI] engine request ${why} while it ran; stopping its Prolog goal (the next request restarts the session)`,
    );
    void session.interrupt();
  };
  const runningOf = (
    socket: net.Socket,
    id?: number,
  ): { socket: net.Socket; id: number } | undefined =>
    [...running].find(
      (entry) =>
        entry.socket === socket && (id === undefined || entry.id === id),
    );

  server.on("connection", (socket) => {
    // A peer may disappear while the daemon refuses or drains its socket.
    socket.on("error", () => undefined);
    if (shuttingDown) {
      socket.destroy();
      return;
    }
    clients.add(socket);
    // Request ids are per-connection. Cancel marks must not be daemon-global
    // or Client B's id=1 is poisoned by Client A's cancelOf=1.
    const cancelledRequests = new Set<number>();
    const frameAccumulator = new EngineFrameAccumulator();
    socket.on("data", (chunk: Buffer) => {
      try {
        frameAccumulator.push(chunk, (value) => {
          const request = value as EngineRequest;
          lastActivityAt = Date.now();
          if (shuttingDown) {
            writeSocketFrame(socket, {
              id: request.id,
              ok: false,
              error: ENGINE_SHUTTING_DOWN_ERROR,
              serverPackageVersions,
            } satisfies EngineResponse);
            return;
          }
          if (request.method === "score") {
            void answerScore(socket, request);
            return;
          }
          // A mark that is not a number never matches a request id.
          if (request.method === "cancel") {
            cancelledRequests.add(request.cancelOf as number);
            // A request that already runs cannot be skipped: stop it.
            const target = runningOf(socket, request.cancelOf);
            if (target !== undefined) {
              running.delete(target);
              interruptRunning("was cancelled");
            }
          }
          schedule
            .run(engineRequestKind(request), async () => {
              if (cancelledRequests.delete(request.id)) {
                writeSocketFrame(socket, {
                  id: request.id,
                  ok: false,
                  error: "Kibi engine request cancelled",
                  serverPackageVersions,
                } satisfies EngineResponse);
                return;
              }
              const entry = { socket, id: request.id };
              running.add(entry);
              try {
                const result = await handle(
                  request as QueuedRequest,
                  cancelledRequests,
                  () => socket.destroyed || cancelledRequests.has(request.id),
                );
                writeSocketFrame(socket, {
                  id: request.id,
                  ok: true,
                  result,
                  serverPackageVersions,
                } satisfies EngineResponse);
              } catch (error) {
                writeSocketFrame(socket, {
                  id: request.id,
                  ok: false,
                  error: error instanceof Error ? error.message : String(error),
                  serverPackageVersions,
                } satisfies EngineResponse);
              } finally {
                running.delete(entry);
                // Drop the cancel mark of a request that ran before its
                // cancel arrived.
                cancelledRequests.delete(request.id);
              }
            })
            .catch(() => undefined);
        });
      } catch (error) {
        socket.destroy(
          error instanceof Error ? error : new Error(String(error)),
        );
      }
    });
    socket.on("close", () => {
      // Nobody reads the answer of a request whose client went away.
      if (runningOf(socket) !== undefined) {
        interruptRunning("lost its client");
      }
      clients.delete(socket);
      scheduleIdleExit();
    });
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.socketPath, () => resolve());
    });
  } catch (error) {
    // A daemon that never listened has nothing to watch; a watchdog left
    // behind would later run the shutdown and exit the hosting process.
    clearInterval(workspaceWatchdog);
    throw error;
  }
  if (process.platform !== "win32") {
    try {
      chmodSync(options.socketPath, 0o600);
    } catch {
      // The runtime directory is private; retain a usable socket if a
      // platform does not expose chmod for its local socket implementation.
    }
  }
  scheduleIdleExit();
  await new Promise<void>((resolve) => {
    server.once("close", resolve);
  });
  await shutdownFinished;
}
