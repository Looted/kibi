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

import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import {
  getKbPlPathOverride,
  getPrologTimeoutMs,
  isPrologDebugEnabled,
} from "./env.js";
export { getPrologTimeoutMs };
import { kibiPackageVersions } from "./package-versions.js";
import { writePerformanceTraceEvent } from "./performance-trace.js";
import { escapeAtom } from "./prolog/codec.js";
import {
  type PrologErrorRecord,
  extractPrologErrorRecord,
} from "./prolog/error-terms.js";
import {
  FrameProtocolError,
  FrameReader,
  QUERY_SERVER_FILE,
  QUERY_SERVER_GOAL,
  type ResponseFrame,
  bindingsOf,
  decodeJsonRpcSegment,
  encodeJsonRpcFrame,
  encodeQueryFrame,
} from "./prolog/frame-protocol.js";
import { BoundedQueryCache } from "./prolog/query-cache.js";
import {
  type EngineRpcMethod,
  type EngineRpcParams,
  type EngineRpcResponse,
  isKibiErrorCode,
  isMutatingRpcMethod,
} from "./prolog/rpc-protocol.js";
import {
  type ResolvedSwipl,
  resolveSwipl,
  swiplChildEnv,
} from "./prolog/swipl-resolver.js";
import {
  PROLOG_UTF8_STREAMS_GOAL,
  decodeGoalFromEnvGoal,
  encodeGoalForEnv,
  utf8ChunkDecoder,
  utf8LocaleEnv,
} from "./prolog/utf8-transport.js";
import { ReadWriteQueue } from "./read-write-queue.js";

const importMetaDir = path.dirname(fileURLToPath(import.meta.url));
/** The error of a query whose goal has no solution (plain failure, not an engine error). */
export const QUERY_NO_SOLUTION_MESSAGE = "Query failed";
/** The error of a query whose Prolog process ended before it answered. */
export const PROLOG_INTERRUPTED_ERROR =
  "Query interrupted because the Prolog process terminated";

const DEFAULT_PROLOG_OUTPUT_MAX_BUFFER_BYTES = 8 * 1024 * 1024;
/** Bounded tail kept for live child stderr (startup diagnostics and stage markers). */
const MAX_ERROR_BUFFER_BYTES = 64 * 1024;
const PROLOG_OUTPUT_OVERFLOW_ERROR =
  "Query exceeded bounded Prolog output capacity (ENOBUFS); narrow the operation or reduce stored entity size";
const require = createRequire(import.meta.url);

/** The JavaScript runtime that hosts this process, reported to the child. */
function runtimeIdentity(): { name: string; version: string } {
  // rationale: the tests run under Bun only, so the Node identity is
  // unreachable there.
  // Stryker disable next-line all
  const name = process.versions.bun === undefined ? "node" : "bun";
  // rationale: as above, the Node version is never read under Bun.
  // Stryker disable next-line all
  return { name, version: process.versions.bun ?? process.versions.node };
}

export function resolveKbPlPath(): string {
  const overrideKbPath = getKbPlPathOverride();
  if (overrideKbPath) {
    return overrideKbPath;
  }

  // Strategy 1: Resolve the @getkibi/core package and derive the source file path.
  // This works in npm workspaces where @getkibi/core is a direct dependency of @getkibi/cli.
  try {
    try {
      // First try: resolve as a file within the package
      return require.resolve("@getkibi/core/src/kb.pl");
    } catch {
      // Fall back: resolve package entry point and derive path
      const coreMain = require.resolve("@getkibi/core");
      const coreDir = path.dirname(coreMain);
      return path.join(coreDir, "src", "kb.pl");
    }
  } catch {
    // Both resolution strategies failed
  }

  // Strategy 2: Walk up from importMetaDir looking for packages/core/src/kb.pl.
  // This works when running from the source tree (e.g., during development).
  let currentDir = importMetaDir;
  while (currentDir !== path.dirname(currentDir)) {
    const candidate = path.join(currentDir, "packages", "core", "src", "kb.pl");
    if (existsSync(candidate)) {
      return candidate;
    }
    currentDir = path.dirname(currentDir);
  }

  throw new Error(
    "Unable to resolve kb.pl. Expected @getkibi/core to be installed (node_modules) " +
      "or to be running inside the monorepo checkout.",
  );
}
export interface PrologOptions {
  /**
   * Explicit SWI-Prolog executable. When omitted, the executable comes from
   * the resolver (KIBI_SWIPL, the bundled platform package, then PATH).
   */
  swiplPath?: string;
  /** Resolver seam for tests; defaults to the per-process SWI-Prolog resolver. */
  swiplResolver?: () => ResolvedSwipl;
  timeout?: number;
  /**
   * Force one-shot SWI execution. Production callers are Node-only and keep
   * one interactive process alive; the fallback is retained for isolated
   * repository tests that still run under Bun.
   */
  oneShot?: boolean;
  /**
   * Bounded stdout/stderr capacity per query. Defaults to 8 MiB; tests inject
   * a small cap to exercise the overflow path deterministically.
   */
  maxOutputBytes?: number;
  /**
   * Save the attached KB after each write on the interactive process
   * (default true). A scratch KB that is only queried in this process, such
   * as the staged check's temporary stores, passes false: saving the whole
   * store after every batch made projecting a large KB quadratic. An
   * explicit kb_save goal still saves.
   */
  saveAfterWrites?: boolean;
  /**
   * Prolog threads that answer read-only queries beside each other (default
   * 0: every query runs alone, in order). A query passed `readOnly` runs on
   * one of them while other reads run; any other query waits for the reads
   * to finish and runs alone.
   */
  readConnections?: number;
}

/**
 * Raised when a query reaches an interactive process that was started and
 * later terminated (output overflow, timeout, crash, or explicit terminate).
 * Such a port must be restarted by its owner (the engine daemon recycles it);
 * it never degrades into isolated one-shot SWI processes, which would lose
 * the attached KB and every module loaded into the interactive session.
 */
export class PrologProcessTerminatedError extends Error {
  readonly code = "prolog_process_terminated";
  readonly reason: string;

  constructor(reason: string) {
    super(
      `Kibi Prolog process is no longer running (${reason}); the interactive session and its attached KB were lost. The owning engine must restart it before serving more queries — run 'kibi engine stop' and retry if this persists.`,
    );
    this.name = "PrologProcessTerminatedError";
    this.reason = reason;
  }
}

export interface QueryResult {
  success: boolean;
  bindings: Record<string, string>;
  error?: string;
  errorRecord?: PrologErrorRecord;
}

export function registerProcessExitOnce(
  current: (() => void) | null,
  handler: () => void,
  on: (event: "exit", listener: () => void) => void = (event, listener) =>
    process.on(event, listener),
): () => void {
  if (current) return current;
  on("exit", handler);
  return handler;
}

export function bindProcessExitHandler(
  current: (() => void) | null,
  terminate: () => void | Promise<void>,
  on: (event: "exit", listener: () => void) => void = (event, listener) =>
    process.on(event, listener),
): () => void {
  return registerProcessExitOnce(
    current,
    () => {
      void terminate();
    },
    on,
  );
}

/** A query that waits for its response frame. */
type PendingQuery = {
  readonly child: ChildProcess;
  /** The response frame arrived. */
  readonly answer: (frame: ResponseFrame) => void;
  /** The session ended before the response arrived. */
  readonly fail: (kind: "overflow" | "lost") => void;
};

export class PrologProcess {
  private process: ChildProcess | null = null;
  private explicitSwiplPath: string | undefined;
  private readonly swiplResolver: () => ResolvedSwipl;
  private timeout: number;
  private readonly saveAfterWrites: boolean;
  // start() resets these before any output can arrive.
  private errorBuffer!: string;
  private errorBufferBytes!: number;
  private decodeError = utf8ChunkDecoder();
  private frameReader!: FrameReader;
  /** The queries that wait for their response frame, by frame id. */
  private readonly pendingQueries = new Map<number, PendingQuery>();
  private nextFrameId = 0;
  /** True once the server sent its ready frame. */
  private serverReady = false;
  private cache = new BoundedQueryCache<QueryResult>();
  private readonly schedule: ReadWriteQueue;
  private readonly readConnections: number;
  private bootstrapBypass = false;
  private terminationPromise: Promise<void> | null = null;
  private oneShotProcesses = new Set<ChildProcess>();
  private useOneShotMode: boolean;
  private attachedKbPath: string | null = null;
  private onProcessExit: (() => void) | null = null;
  private readonly maxOutputBytes: number;
  /**
   * Set once start() spawned an interactive process. From then on the
   * isolated one-shot fallback is unreachable: a lost interactive process
   * must fail loudly instead of silently changing execution semantics.
   */
  private interactiveStarted = false;
  private terminationReason: string | null = null;

  constructor(options: PrologOptions = {}) {
    this.explicitSwiplPath = options.swiplPath || undefined;
    this.swiplResolver = options.swiplResolver ?? (() => resolveSwipl());
    this.timeout = getPrologTimeoutMs(options.timeout, 30000);
    this.saveAfterWrites = options.saveAfterWrites !== false;
    const readConnections = Number(options.readConnections);
    this.readConnections =
      // rationale: when readConnections is 0, `>= 0 ? 0 : 0` still yields 0.
      // Stryker disable next-line EqualityOperator
      Number.isInteger(readConnections) && readConnections > 0
        ? readConnections
        : 0;
    this.schedule = new ReadWriteQueue(Math.max(1, this.readConnections));
    const maxOutputBytes = Number(options.maxOutputBytes);
    this.maxOutputBytes =
      Number.isInteger(maxOutputBytes) && maxOutputBytes > 0
        ? maxOutputBytes
        : DEFAULT_PROLOG_OUTPUT_MAX_BUFFER_BYTES;
    this.useOneShotMode =
      options.oneShot ??
      (process.env.NODE_ENV === "test" &&
        // rationale: the tests always run under Bun, where Bun is defined.
        // Stryker disable next-line ConditionalExpression,EqualityOperator,StringLiteral
        typeof (globalThis as { Bun?: unknown }).Bun !== "undefined");
  }

  /**
   * Tells the KB how large one `kb_query_entities` page may be: half this
   * process's output bound, so the answer text around the rows never brings
   * a page to the bound that ends the session.
   */
  private pageBytesFlagGoal(): string {
    return `create_prolog_flag(kibi_query_page_bytes, ${Math.floor(this.maxOutputBytes / 2)}, [type(integer)])`;
  }

  attachProcessExitHandler(
    on: (event: "exit", listener: () => void) => void = (event, listener) =>
      process.on(event, listener),
  ): void {
    this.onProcessExit = bindProcessExitHandler(
      this.onProcessExit,
      () => this.terminate(),
      on,
    );
  }

  /**
   * True when every query runs in its own isolated SWI process, so callers
   * must not rely on state (loaded modules) carried between queries.
   */
  get oneShotMode(): boolean {
    return this.useOneShotMode || !this.interactiveStarted;
  }

  /**
   * True once a started interactive process has been lost. The owner must
   * restart it (and re-establish its session state) before querying again.
   */
  needsRestart(): boolean {
    return this.interactiveStarted && !this.isProcessUsable();
  }

  /**
   * The executable and SWI home to launch. An explicit `swiplPath` is used
   * verbatim; otherwise the per-process resolver decides, so a missing or
   * damaged runtime fails with its complete remediation text.
   */
  private launchTarget(): { bin: string; env: Record<string, string> } {
    const explicit = this.explicitSwiplPath;
    if (explicit !== undefined) return { bin: explicit, env: utf8LocaleEnv() };
    const resolved = this.swiplResolver();
    return {
      bin: resolved.bin,
      env: { ...utf8LocaleEnv(), ...swiplChildEnv(resolved) },
    };
  }

  async start(): Promise<void> {
    const explicit = this.explicitSwiplPath;
    if (
      explicit !== undefined &&
      !existsSync(explicit) &&
      explicit !== "swipl"
    ) {
      throw new Error(
        `SWI-Prolog not found at ${explicit}. Please install SWI-Prolog or check your PATH.`,
      );
    }
    const launch = this.launchTarget();

    const kbPath = resolveKbPlPath();
    const serverPath = path.join(path.dirname(kbPath), QUERY_SERVER_FILE);
    this.interactiveStarted = true;
    this.terminationReason = null;
    this.invalidateCache();
    const runtime = runtimeIdentity();
    this.process = spawn(
      launch.bin,
      [
        "-g",
        `${PROLOG_UTF8_STREAMS_GOAL}, use_module('${escapeAtom(kbPath)}'), use_module(library(semweb/rdf_db)), use_module('${escapeAtom(serverPath)}'), ${this.pageBytesFlagGoal()}`,
        "-g",
        QUERY_SERVER_GOAL,
        "-t",
        "halt",
        "--quiet",
      ],
      {
        // rationale: the tests run on POSIX hosts, where every child leads
        // its own process group.
        // Stryker disable next-line ConditionalExpression,StringLiteral
        detached: process.platform !== "win32",
        env: {
          ...process.env,
          ...launch.env,
          KIBI_RUNTIME_NAME: runtime.name,
          KIBI_RUNTIME_VERSION: runtime.version,
          KIBI_PACKAGE_VERSIONS: kibiPackageVersions(),
        },
      },
    );
    this.clearQueryBuffers();
    this.decodeError = utf8ChunkDecoder();
    this.frameReader = new FrameReader(this.maxOutputBytes);
    this.pendingQueries.clear();
    this.serverReady = false;

    if (!this.process.stdout || !this.process.stderr || !this.process.stdin) {
      throw new Error("Failed to spawn Prolog process");
    }

    const child = this.process;
    this.process.stdout.on("data", (chunk: Buffer) => {
      this.readFrames(child, chunk);
    });

    this.process.stderr.on("data", (chunk: Buffer) => {
      this.appendErrorChunk(child, chunk);
    });

    // A write racing the child's death (native crash, external kill) fails
    // asynchronously with EPIPE. Unhandled, that error event crashes the
    // whole host (the engine daemon); record the loss instead so the owner
    // sees needsRestart() and the in-flight query reports the termination.
    this.process.stdin.on("error", (error: NodeJS.ErrnoException) => {
      if (this.process === child) {
        this.terminationReason ??= `stdin ${error.code ?? "error"}`;
      }
    });
    // A child that ends while queries wait answers each of them at once.
    // rationale: failPendingQueries checks `kind === "overflow"`, so any non-"overflow" string takes the lost branch.
    // Stryker disable next-line StringLiteral
    child.once("exit", () => this.failPendingQueries(child, "lost"));

    this.attachProcessExitHandler();

    await this.waitForReady();
  }

  private async waitForReady(): Promise<void> {
    // Wait for Prolog to initialize and detect startup failures explicitly.
    const start = Date.now();
    const maxStartWait = 2000; // ms

    for (;;) {
      // If process exited or was killed, surface the error buffer. A signal
      // kill leaves exitCode null but populates signalCode, so both must be
      // checked or an externally killed child looks "still starting".
      if (
        !this.process ||
        this.process.killed ||
        this.process.exitCode !== null ||
        this.process.signalCode !== null
      ) {
        throw new Error(
          `Prolog process terminated unexpectedly during startup: ${this.translateError(this.errorBuffer)}`,
        );
      }

      // If stderr contains an ERROR, fail fast with translated message.
      if (this.errorBuffer.includes("ERROR")) {
        throw new Error(
          `Failed to load kb module: ${this.translateError(this.errorBuffer)}`,
        );
      }

      // The server announces itself once the KB and its own module loaded.
      if (this.serverReady) return;

      // The checks above run once more after the last pause, so a late
      // error still fails the start.
      if (Date.now() - start >= maxStartWait) return;

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  query(goal: string | string[]): Promise<QueryResult> {
    return this.runQuery(goal, false);
  }

  /**
   * Run a goal that only reads the store. With read connections it runs
   * beside other reads; without them it behaves exactly like `query`.
   */
  queryRead(goal: string): Promise<QueryResult> {
    return this.runQuery(goal, true);
  }

  /**
   * Ask the query server whether a client may run `goal`; nothing in it runs.
   * The answer succeeds when it may. The text travels as it is, so it is
   * neither normalized, cached nor taken for a write.
   */
  checkGoal(goal: string, readOnly: boolean): Promise<QueryResult> {
    const kind = readOnly && this.readConnections > 0 ? "read" : "write";
    return this.schedule.run(kind, async (slot) => {
      if (!this.isProcessUsable()) throw this.lostProcessError();
      const startedAt = performance.now();
      try {
        return await this.runInteractiveQuery(
          goal,
          kind === "read" ? slot + 1 : 0,
          false,
          true,
          "C",
        );
      } finally {
        if (process.env.KIBI_PERF_TIMINGS === "1") {
          writePerformanceTraceEvent({
            kind: "prolog-round-trip",
            durationMs: performance.now() - startedAt,
          });
        }
      }
    });
  }

  /**
   * Run a multi-step session bootstrap (start, attach, load modules) under
   * the exclusive write lock so no concurrent read or write can observe a
   * half-booted child process.
   */
  async withExclusiveBootstrap<T>(
    setup: (query: (goal: string) => Promise<QueryResult>) => Promise<T>,
  ): Promise<T> {
    // rationale: ReadWriteQueue.run checks `kind === "read"`, so any non-"read" string runs exclusively as a write.
    // Stryker disable next-line StringLiteral
    return this.schedule.run("write", async () => {
      this.invalidateCache();
      const bootstrapQuery = (goal: string): Promise<QueryResult> => {
        this.bootstrapBypass = true;
        try {
          return this.query(goal);
        } finally {
          this.bootstrapBypass = false;
        }
      };
      return setup(bootstrapQuery);
    });
  }

  private async runQuery(
    goal: string | string[],
    readOnly: boolean,
  ): Promise<QueryResult> {
    const bypassSchedule = this.bootstrapBypass;
    // A lost interactive session must fail before any cached answer is served.
    if (!this.useOneShotMode && this.needsRestart()) {
      throw this.lostProcessError();
    }

    const isSingleGoal = typeof goal === "string";
    const goalKey = isSingleGoal ? goal : null;
    const cacheable = goalKey !== null && this.isCacheableGoal(goalKey);

    const lookupCachedResult = (): QueryResult | undefined => {
      // rationale: goalKey === null only narrows the type for Map<string, QueryResult>.get;
      // cache never stores a null key, so cache.get(null) is always undefined.
      // Stryker disable next-line ConditionalExpression
      if (goalKey === null) return undefined;
      const cacheLookupStartedAt =
        process.env.KIBI_PERF_TIMINGS === "1" ? performance.now() : null;
      const cachedResult = this.cache.get(goalKey);
      if (cachedResult && cacheLookupStartedAt !== null) {
        writePerformanceTraceEvent({
          kind: "prolog-process-cache-hit",
          durationMs: performance.now() - cacheLookupStartedAt,
        });
      }
      return cachedResult;
    };

    if (this.useOneShotMode) {
      const cachedResult = lookupCachedResult();
      if (cachedResult) return cachedResult;
      const oneShotResult = await this.queryOneShot(goal);
      // Compound goals are read-after-write sensitive, so keep them out of the
      // cache to mirror the interactive path and let later reads observe
      // same-session writes (e.g. kb_status freshness after a file lands).
      const isBatchGoal =
        isSingleGoal && /^\s*\(/.test(this.normalizeGoal(goal));
      const shouldCache = cacheable && !isBatchGoal;
      if (!shouldCache && !readOnly && oneShotResult.success) {
        this.invalidateCache();
      }
      if (shouldCache && oneShotResult.success) {
        this.cache.set(goalKey, oneShotResult);
      }
      return oneShotResult;
    }

    if (!isSingleGoal) {
      // A batch is one logical write.  Wrapping it here keeps RDF mutations
      // atomic in the long-lived process; persistence is appended by the
      // interactive wrapper once the transaction succeeds.
      const batchGoal = `rdf_transaction((${goal.map((item) => this.normalizeGoal(item)).join(", ")}))`;
      return this.runQuery(batchGoal, false);
    }

    if (!this.isProcessUsable()) {
      const cachedResult = lookupCachedResult();
      if (cachedResult) return cachedResult;
      // Keep the low-level PrologPort useful for isolated callers that only
      // need a single read (and for legacy unit fixtures).  Normal CLI/MCP
      // runtimes provide an EngineClient, while explicitly attached callers
      // call start() and stay interactive; this fallback never participates
      // in the engine-backed workflow. A started process that was lost has
      // already been refused above.
      return this.execOneShot(goal as string, this.attachedKbPath);
    }

    // Treat any batch/compound goal as non-cacheable to preserve
    // read-after-write consistency. A batch goal is produced when
    // query(string[]) rewrites its inputs into "(goal1, goal2, ...)"
    // which isCacheableGoal() would otherwise mis-classify as cacheable.
    const isBatchGoal = /^\s*\(/.test(this.normalizeGoal(goal));
    const shouldCache = cacheable && !isBatchGoal;

    if (bypassSchedule) {
      return this.runInteractiveQuery(goal, 0, false, false);
    }

    // A read runs on one of the read connections beside other reads; every
    // other query runs alone on connection 0, after the reads before it.
    // Cache lookup happens inside the queue so a read queued behind a write
    // never returns stale pre-write data.
    const kind = readOnly && this.readConnections > 0 ? "read" : "write";
    return this.schedule.run(kind, async (slot) => {
      const tracingEnabled = process.env.KIBI_PERF_TIMINGS === "1";
      let roundTripStartedAt: number | null = null;
      try {
        if (!this.isProcessUsable()) {
          throw this.lostProcessError();
        }
        const cachedResult = lookupCachedResult();
        if (cachedResult) {
          return cachedResult;
        }
        // A read changes nothing, so what is cached still holds.
        if (!shouldCache && !readOnly) {
          this.invalidateCache();
        }
        if (tracingEnabled) roundTripStartedAt = performance.now();
        return await this.runInteractiveQuery(
          goal,
          kind === "read" ? slot + 1 : 0,
          shouldCache,
          readOnly,
        );
      } finally {
        if (roundTripStartedAt !== null) {
          writePerformanceTraceEvent({
            kind: "prolog-round-trip",
            durationMs: performance.now() - roundTripStartedAt,
          });
        }
      }
    });
  }

  private async runInteractiveQuery(
    goal: string,
    connection: number,
    shouldCache: boolean,
    readOnly: boolean,
    frameKind: "Q" | "C" = "Q",
  ): Promise<QueryResult> {
    if (this.pendingQueries.size === 0) this.clearQueryBuffers();

    const debug = isPrologDebugEnabled();
    const checking = frameKind === "C";
    const normalizedGoal = checking ? goal : this.normalizeGoal(goal);
    const goalLabel = this.goalLabel(normalizedGoal);
    const shouldPersist =
      !checking &&
      this.saveAfterWrites &&
      this.isMutatingGoal(normalizedGoal) &&
      !normalizedGoal.includes("kb_save") &&
      !normalizedGoal.includes("kb_commit_upsert");
    const goalWithPersistence = shouldPersist
      ? `(${normalizedGoal}, kb_save)`
      : normalizedGoal;
    const start = Date.now();
    const child = this.process as ChildProcess;
    const frameId = ++this.nextFrameId;

    if (debug) {
      console.error(`[prolog debug] start query: ${goalLabel}`);
    }

    return new Promise((resolve, reject) => {
      const settle = (): void => {
        clearTimeout(timeoutId);
        this.pendingQueries.delete(frameId);
      };
      const timeoutId = setTimeout(() => {
        const stage = this.lastDiagnosticStage(this.errorBuffer) ?? "unknown";
        const msg = `Query timeout after ${this.timeout / 1000}s (stage=${stage}, pid=${child.pid ?? 0}, killed=${child.killed ? "yes" : "no"}, exitCode=${child.exitCode}, signal=${child.signalCode}, goal=${goalLabel}). Kibi stopped that Prolog session and the next command starts a fresh one, so a goal that times out again is too slow for this knowledge base, not stuck: narrow it (for example kibi check --rules <rule>). Run 'kibi engine stop' only when fresh commands hang before their first goal.`;
        if (debug) {
          console.error(`[prolog debug] timeout: ${msg}`);
          const runtime = this.errorBuffer
            .split("\n")
            .find((line) => line.includes("__KIBI_RUNTIME__"));
          console.error(
            `[prolog debug] runtime=${runtime ?? "unknown"} packages=${kibiPackageVersions()}`,
          );
        }
        settle();
        this.terminationReason = `query timeout: ${goalLabel}`;
        void this.terminate().finally(() => {
          reject(new Error(msg));
        });
      }, this.timeout);

      const answer = (frame: ResponseFrame): void => {
        settle();
        // The server captured everything the goal wrote to stderr; the
        // live stderr only carries startup output and stage markers.
        // rationale: diagnostics is only checked for "ERROR"; any non-"ERROR"
        // fallback string behaves identically when segments[0] is absent.
        // Stryker disable next-line StringLiteral
        const diagnostics = frame.segments[0] ?? "";
        if (diagnostics.includes("ERROR")) {
          if (debug) {
            console.error(
              `[prolog debug] query error: ${goalLabel} error=${diagnostics.split("\n")[0]}`,
            );
          }
          const classified = this.classifyErrorOutput(diagnostics);
          resolve({
            success: false,
            bindings: {},
            error: this.addDiagnosticStage(
              classified.message,
              normalizedGoal,
              diagnostics,
            ),
            ...(classified.record ? { errorRecord: classified.record } : {}),
          });
          return;
        }
        if (frame.status === "F") {
          resolve({
            success: false,
            bindings: {},
            error: QUERY_NO_SOLUTION_MESSAGE,
          });
          return;
        }
        const result = {
          success: true,
          bindings: bindingsOf(frame.segments),
        };
        // A check or a read changes nothing, so what is cached still holds.
        if (!shouldCache && !readOnly) {
          this.invalidateCache();
        }
        if (shouldCache) {
          this.cache.set(goal, result);
        }
        if (debug) {
          console.error(
            `[prolog debug] query success: ${goalLabel} elapsed=${(Date.now() - start) / 1000}s`,
          );
        }
        resolve(result);
      };

      this.pendingQueries.set(frameId, {
        child,
        answer,
        fail: (kind) => {
          settle();
          if (kind === "overflow") {
            this.terminationReason = `output overflow (ENOBUFS): ${goalLabel}`;
            void this.terminate().finally(() => {
              resolve({
                success: false,
                bindings: {},
                error: PROLOG_OUTPUT_OVERFLOW_ERROR,
              });
            });
            return;
          }
          this.terminationReason ??= `process exited during query: ${goalLabel}`;
          resolve({
            success: false,
            bindings: {},
            error: PROLOG_INTERRUPTED_ERROR,
          });
        },
      });
      (child.stdin as NodeJS.WritableStream).write(
        encodeQueryFrame(connection, frameId, goalWithPersistence, frameKind),
      );
    });
  }

  /** Execute a group of goals as one transaction and one durable save. */
  async queryBatch(goals: readonly string[]): Promise<QueryResult> {
    return this.query([...goals]);
  }

  /**
   * Invoke a registered typed JSON-RPC command over a `J` frame.
   * Arbitrary Prolog goals are never accepted or evaluated on this path.
   */
  async rpc<M extends EngineRpcMethod>(
    method: M,
    params: EngineRpcParams<M>,
    options?: { readonly readOnly?: boolean },
  ): Promise<EngineRpcResponse<M>> {
    if (this.useOneShotMode) {
      return {
        ok: false,
        error: {
          code: "internal_error",
          message: "Typed JSON-RPC requires an interactive PrologProcess",
          details: { method },
        },
      };
    }
    if (this.needsRestart()) {
      throw this.lostProcessError();
    }
    if (!this.isProcessUsable()) {
      return {
        ok: false,
        error: {
          code: "interrupted",
          message: "PrologProcess is not running; call start() before rpc()",
          details: { method },
        },
      };
    }

    const isMutating = isMutatingRpcMethod(method);
    const readOnly = (options?.readOnly ?? !isMutating) && !isMutating;
    const kind = readOnly && this.readConnections > 0 ? "read" : "write";

    const runInteractiveRpc = async (
      connection: number,
    ): Promise<EngineRpcResponse<M>> => {
      if (this.pendingQueries.size === 0) this.clearQueryBuffers();
      const child = this.process as ChildProcess;
      const frameId = ++this.nextFrameId;

      return new Promise((resolve, reject) => {
        const settle = (): void => {
          clearTimeout(timeoutId);
          this.pendingQueries.delete(frameId);
        };
        const timeoutId = setTimeout(() => {
          settle();
          this.terminationReason = `rpc timeout: ${method}`;
          void this.terminate().finally(() => {
            reject(
              new Error(
                `RPC timeout after ${this.timeout / 1000}s (method=${method}, pid=${child.pid ?? 0})`,
              ),
            );
          });
        }, this.timeout);

        const answer = (frame: ResponseFrame): void => {
          settle();
          let decoded: unknown;
          try {
            decoded = decodeJsonRpcSegment(frame.segments);
          } catch (parseErr) {
            resolve({
              ok: false,
              error: {
                code: "internal_error",
                message: `Malformed JSON-RPC response for ${method}: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
                details: { method },
              },
            });
            return;
          }
          if (
            typeof decoded !== "object" ||
            decoded === null ||
            !("ok" in decoded)
          ) {
            resolve({
              ok: false,
              error: {
                code: "internal_error",
                message: `Unexpected JSON-RPC envelope for ${method}`,
                details: { method },
              },
            });
            return;
          }
          const envelope = decoded as {
            ok: unknown;
            result?: unknown;
            error?: { code?: unknown; message?: unknown; details?: unknown };
          };
          if (envelope.ok === true) {
            if (isMutating) {
              this.invalidateCache();
            }
            resolve({
              ok: true,
              result: envelope.result as EngineRpcResponse<M> extends {
                ok: true;
                result: infer R;
              }
                ? R
                : never,
            });
            return;
          }
          const rawCode = envelope.error?.code;
          resolve({
            ok: false,
            error: {
              code: isKibiErrorCode(rawCode) ? rawCode : "internal_error",
              message:
                typeof envelope.error?.message === "string"
                  ? envelope.error.message
                  : `RPC method failed: ${method}`,
              details:
                typeof envelope.error?.details === "object" &&
                envelope.error.details !== null
                  ? (envelope.error.details as Readonly<
                      Record<string, unknown>
                    >)
                  : {},
            },
          });
        };

        this.pendingQueries.set(frameId, {
          child,
          answer,
          fail: (failKind) => {
            settle();
            if (failKind === "overflow") {
              this.terminationReason = `output overflow (ENOBUFS): rpc:${method}`;
              void this.terminate().finally(() => {
                resolve({
                  ok: false,
                  error: {
                    code: "overflow",
                    message: PROLOG_OUTPUT_OVERFLOW_ERROR,
                    details: { method },
                  },
                });
              });
              return;
            }
            this.terminationReason ??= `process exited during rpc: ${method}`;
            resolve({
              ok: false,
              error: {
                code: "interrupted",
                message: PROLOG_INTERRUPTED_ERROR,
                details: { method },
              },
            });
          },
        });

        (child.stdin as NodeJS.WritableStream).write(
          encodeJsonRpcFrame(
            connection,
            frameId,
            method,
            params as Readonly<Record<string, unknown>>,
          ),
        );
      });
    };

    return this.schedule.run(kind, async (slot) => {
      if (!this.isProcessUsable()) {
        throw this.lostProcessError();
      }
      return runInteractiveRpc(kind === "read" ? slot + 1 : 0);
    });
  }

  invalidateCache(): void {
    this.cache.clear();
  }

  private isCacheableGoal(goal: string): boolean {
    const trimmed = goal.trim();
    if (
      trimmed.startsWith("rdf_transaction(") ||
      this.isMutatingGoal(trimmed)
    ) {
      return false;
    }
    return !(
      trimmed.startsWith("kb_attach(") ||
      trimmed.startsWith("kb_detach") ||
      trimmed.startsWith("kb_save") ||
      trimmed.startsWith("kb_storage_status") ||
      trimmed.startsWith("kb_storage_compact") ||
      trimmed.startsWith("kb_storage_export") ||
      trimmed.startsWith("status:") ||
      // The preview stages a write in a rolled-back transaction: never
      // answer it from the cache of an earlier payload.
      trimmed.startsWith("kb_preview_upsert_contradiction(")
    );
  }

  private isMutatingGoal(goal: string): boolean {
    return /(?:kb_(?:assert|delete|retract|commit|save|log)_|\bkb_save\b|\brdf_(?:assert|retract))/u.test(
      goal,
    );
  }

  /** `goal` is already normalized, so it has no surrounding space. */
  private isExplicitSaveGoal(goal: string): boolean {
    return goal.startsWith("kb_save");
  }

  private async queryOneShot(goal: string | string[]): Promise<QueryResult> {
    if (Array.isArray(goal)) {
      return this.execOneShot(goal, this.attachedKbPath);
    }

    const trimmedGoal = this.normalizeGoal(goal);

    // Keep a lightweight compatibility layer for callers that rely on
    // stateful attach/detach across multiple query() calls.
    if (trimmedGoal.startsWith("kb_detach")) {
      this.attachedKbPath = null;
      return { success: true, bindings: {} };
    }

    const attachMatch = trimmedGoal.match(/^kb_attach\('(.+)'\)$/);
    if (attachMatch) {
      // The pattern needs at least one character, so the path is never empty.
      const attachPath = attachMatch[1] as string;
      if (this.attachedKbPath !== null) {
        return {
          success: false,
          bindings: {},
          error: "KB already attached",
        };
      }
      const attachResult = await this.execOneShot(trimmedGoal, null);
      if (attachResult.success) {
        this.attachedKbPath = attachPath;
      }
      return attachResult;
    }

    return this.execOneShot(trimmedGoal, this.attachedKbPath);
  }

  private execOneShot(
    goal: string,
    kbPath: string | null,
  ): Promise<QueryResult>;
  private execOneShot(
    goal: string[],
    kbPath: string | null,
  ): Promise<QueryResult>;
  private async execOneShot(
    goal: string | string[],
    kbPath: string | null,
  ): Promise<QueryResult> {
    const originalGoalList = Array.isArray(goal)
      ? goal.map((item) => this.normalizeGoal(item))
      : [this.normalizeGoal(goal)];
    const explicitSaveRequested = Array.isArray(goal)
      ? originalGoalList.some((item) => this.isExplicitSaveGoal(item))
      : false;
    const goalList = explicitSaveRequested
      ? originalGoalList.filter((item) => !this.isExplicitSaveGoal(item))
      : originalGoalList;
    const isBatch = goalList.length > 1;
    const combinedGoal =
      goalList.length === 0
        ? "true"
        : goalList.length === 1
          ? (goalList[0] as string)
          : `(${goalList.join(", ")})`;
    const kbModulePath = resolveKbPlPath();
    const prologGoal = [
      PROLOG_UTF8_STREAMS_GOAL,
      `use_module('${escapeAtom(kbModulePath)}')`,
      "use_module(library(semweb/rdf_db))",
      "set_prolog_flag(answer_write_options, [max_depth(0), quoted(true)])",
      this.pageBytesFlagGoal(),
      decodeGoalFromEnvGoal("KIBI_GOAL", "GoalAtom"),
      "read_term_from_atom(GoalAtom, Goal, [variable_names(Vars)])",
      kbPath ? "getenv('KIBI_KB_PATH', KBPath), kb_attach(KBPath)" : "true",
      isBatch ? "WrappedGoal = rdf_transaction(Goal)" : "WrappedGoal = Goal",
      "(catch(call(WrappedGoal), E, (write(user_error, '__KIBI_ERROR__:'), write_term(user_error, E, [quoted(true), max_depth(8)]), nl(user_error), print_message(error, E), fail)) -> QuerySucceeded = true ; QuerySucceeded = false)",
      kbPath &&
      (explicitSaveRequested ||
        goalList.some((item) => this.isMutatingGoal(item)))
        ? "(QuerySucceeded == true -> kb_save ; true)"
        : "true",
      kbPath ? "kb_detach" : "true",
      "(QuerySucceeded == true -> (forall(member(Name=Value, Vars), (write(Name), write('='), write_term(Value, [quoted(true), max_depth(0)]), writeln('.'))), writeln('__KIBI_TRUE__.')) ; writeln('__KIBI_FALSE__.'))",
    ].join(", ");

    const { name: runtimeName, version: runtimeVersion } = runtimeIdentity();
    const packageVersions = kibiPackageVersions();

    let child: ChildProcess;
    try {
      const launch = this.launchTarget();
      child = spawn(launch.bin, ["-q", "-g", prologGoal, "-t", "halt"], {
        // rationale: as above, the tests run on POSIX hosts only.
        // Stryker disable next-line ConditionalExpression,StringLiteral
        detached: process.platform !== "win32",
        env: {
          ...process.env,
          ...launch.env,
          KIBI_GOAL: encodeGoalForEnv(combinedGoal),
          KIBI_RUNTIME_NAME: runtimeName,
          KIBI_RUNTIME_VERSION: runtimeVersion,
          KIBI_PACKAGE_VERSIONS: packageVersions,
          ...(kbPath ? { KIBI_KB_PATH: kbPath } : {}),
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      return {
        success: false,
        bindings: {},
        error: error instanceof Error ? error.message : String(error),
      };
    }

    this.oneShotProcesses.add(child);
    let outputOverflowed = false;
    let timedOut = false;
    let termination: Promise<void> | null = null;

    type Captured = {
      text: string;
      bytes: number;
      decode: (chunk: Buffer) => string;
    };
    const capture = (): Captured => ({
      text: "",
      bytes: 0,
      decode: utf8ChunkDecoder(),
    });
    const out = capture();
    const err = capture();
    const appendChunk = (stream: Captured, chunk: Buffer): void => {
      const remaining = this.maxOutputBytes - stream.bytes;
      if (chunk.byteLength > remaining) {
        // Keep the part that fits: stderr stage markers still name the stage.
        stream.text += stream.decode(chunk.subarray(0, remaining));
        stream.bytes = this.maxOutputBytes;
        outputOverflowed = true;
        termination ??= this.terminateProcessTree(child);
        return;
      }
      stream.text += stream.decode(chunk);
      stream.bytes += chunk.byteLength;
    };

    // Both pipes exist: stdio is ["ignore", "pipe", "pipe"].
    (child.stdout as NodeJS.ReadableStream).on("data", (chunk: Buffer) =>
      appendChunk(out, chunk),
    );
    (child.stderr as NodeJS.ReadableStream).on("data", (chunk: Buffer) =>
      appendChunk(err, chunk),
    );

    const completion = new Promise<Error | undefined>((resolve) => {
      child.once("error", resolve);
      child.once("close", () => resolve(undefined));
    });

    // Cleared as soon as the child finishes, so it fires only while it runs.
    const timeoutId = setTimeout(() => {
      timedOut = true;
      termination ??= this.terminateProcessTree(child);
    }, this.timeout);

    const failure = await completion;
    clearTimeout(timeoutId);
    await termination;
    this.oneShotProcesses.delete(child);
    const stdout = out.text;
    const stderr = err.text;

    const stage = this.lastDiagnosticStage(stderr) ?? "unknown";
    if (isPrologDebugEnabled()) {
      const runtime = stderr
        .split("\n")
        .find((line) => line.includes("__KIBI_RUNTIME__"));
      if (runtime !== undefined) {
        console.error(`[prolog debug] ${runtime}`);
      }
      console.error(
        `[prolog debug] child pid=${child.pid ?? 0} runtime=${runtimeName}@${runtimeVersion} packages=${packageVersions} stage=${stage}`,
      );
    }

    if (timedOut) {
      throw new Error(
        `Query timeout after ${this.timeout / 1000}s (stage=${stage}, pid=${child.pid ?? 0}, goal=${this.goalLabel(combinedGoal)})`,
      );
    }

    if (outputOverflowed) {
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(
          PROLOG_OUTPUT_OVERFLOW_ERROR,
          combinedGoal,
          stderr,
        ),
      };
    }

    if (failure !== undefined) {
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(failure.message, combinedGoal, stderr),
      };
    }

    if (stderr.includes("ERROR")) {
      const classified = this.classifyErrorOutput(stderr);
      return {
        success: false,
        bindings: {},
        error: this.addDiagnosticStage(
          classified.message,
          combinedGoal,
          stderr,
        ),
        ...(classified.record ? { errorRecord: classified.record } : {}),
      };
    }

    if (stdout.includes("__KIBI_TRUE__")) {
      const clean = stdout
        .split("\n")
        .filter((line) => !line.includes("__KIBI_TRUE__"))
        .join("\n");
      return {
        success: true,
        bindings: this.extractBindings(clean),
      };
    }

    if (stdout.includes("__KIBI_FALSE__")) {
      return {
        success: false,
        bindings: {},
        error: "Query returned false",
      };
    }

    return {
      success: false,
      bindings: {},
      error: this.addDiagnosticStage(
        `Query failed - stdout: ${stdout.substring(0, 200)}, stderr: ${stderr.substring(0, 200)}`,
        combinedGoal,
        stderr,
      ),
    };
  }

  private normalizeGoal(goal: string): string {
    return goal.trim().replace(/\.+\s*$/, "");
  }

  private clearQueryBuffers(): void {
    this.errorBuffer = "";
    this.errorBufferBytes = 0;
  }

  /** Hand the child's next stdout chunk to the frame reader. */
  private readFrames(child: ChildProcess, chunk: Buffer): void {
    let frames: ResponseFrame[];
    try {
      frames = this.frameReader.push(chunk);
    } catch (error) {
      // Output that is not a frame leaves the session in an unknown state.
      this.terminationReason ??=
        error instanceof FrameProtocolError ? error.message : "bad output";
      void this.terminate();
      return;
    }
    for (const frame of frames) {
      if (frame.id === 0) this.serverReady = true;
      this.pendingQueries.get(frame.id)?.answer(frame);
    }
    if (this.frameReader.overflowed) {
      this.failPendingQueries(child, "overflow");
    }
  }

  /**
   * End every query waiting on `child`: an overflow ends the session and
   * reports it to each, a lost child interrupts each.
   */
  private failPendingQueries(
    child: ChildProcess,
    kind: "overflow" | "lost",
  ): void {
    for (const pending of [...this.pendingQueries.values()]) {
      if (pending.child === child) pending.fail(kind);
    }
  }

  // Live stderr carries only startup output and diagnostic stage markers
  // (per-query stderr arrives inside each response frame). Keep a bounded
  // tail so overlapping concurrent reads never accumulate stderr until
  // ENOBUFS terminates a healthy session.
  private appendErrorChunk(_child: ChildProcess, chunk: Buffer): void {
    const text = this.decodeError(chunk);
    if (text.length === 0) return;
    const combined = this.errorBuffer + text;
    // rationale: Bun treats the empty encoding as utf8, yielding the same byte length.
    // Stryker disable next-line StringLiteral
    const combinedBytes = Buffer.byteLength(combined, "utf8");
    // rationale: fast path only; falling through clamps negative subarray start to 0 and returns the full buffer identically.
    // Stryker disable next-line BlockStatement,ConditionalExpression,EqualityOperator
    if (combinedBytes <= MAX_ERROR_BUFFER_BYTES) {
      this.errorBuffer = combined;
      this.errorBufferBytes = combinedBytes;
      return;
    }
    const buf = Buffer.from(combined, "utf8");
    let start = buf.byteLength - MAX_ERROR_BUFFER_BYTES;
    // rationale: at start === buf.byteLength, buf[start] is undefined so `(undefined & 0xc0) === 0x80` is false and the loop terminates.
    // Stryker disable next-line ConditionalExpression,EqualityOperator
    while (start < buf.byteLength && ((buf[start] as number) & 0xc0) === 0x80) {
      start += 1;
    }
    const tail = buf.subarray(start);
    this.errorBuffer = tail.toString("utf8");
    this.errorBufferBytes = tail.byteLength;
  }

  private goalLabel(goal: string): string {
    const match = goal
      .trim()
      .match(/^([a-z][A-Za-z0-9_]*(?::[a-z][A-Za-z0-9_]*)?)/);
    return match?.[1] ?? "anonymous";
  }

  private addDiagnosticStage(
    message: string,
    goal: string,
    diagnostics: string,
  ): string {
    // The dry-run contradiction preview reports the same stages as the
    // commit it previews, so its refusal reads exactly like the commit's.
    const label = this.goalLabel(goal);
    if (
      label !== "kb_commit_upsert" &&
      label !== "kb_preview_upsert_contradiction"
    )
      return message;
    const stage = this.lastDiagnosticStage(diagnostics);
    return stage === null ? message : `${message} (stage=${stage})`;
  }

  private lastDiagnosticStage(text: string): string | null {
    const matches = [...text.matchAll(/__KIBI_STAGE__:([^\s\r\n]+)/g)];
    return matches.at(-1)?.[1] ?? null;
  }

  private signalProcessTree(child: ChildProcess, signal: NodeJS.Signals): void {
    const pid = child.pid;
    if (pid === undefined || pid <= 0) return;
    // rationale: the tests run on POSIX hosts, where process groups exist.
    // Stryker disable next-line ConditionalExpression,StringLiteral
    if (process.platform !== "win32") {
      try {
        process.kill(-pid, signal);
        return;
      } catch {
        // Fall back to the direct child when a process group is unavailable.
      }
    }
    try {
      child.kill(signal);
    } catch {
      // The child may have exited between the group and direct kill attempts.
    }
  }

  private async terminateProcessTree(
    child: ChildProcess,
    graceMs = 0,
  ): Promise<void> {
    let closed = false;
    const exited = new Promise<void>((resolve) => {
      const markExited = () => {
        closed = true;
        resolve();
      };
      child.once("close", markExited);
      child.once("error", markExited);
    });
    if (graceMs > 0 && child.exitCode === null && child.signalCode === null) {
      let graceTimer: NodeJS.Timeout | undefined;
      await Promise.race([
        exited,
        new Promise<void>((resolve) => {
          graceTimer = setTimeout(resolve, graceMs);
        }),
      ]);
      // rationale: clearing only lets the event loop exit before the timer;
      // the race above is already decided.
      // Stryker disable next-line CallExpression
      clearTimeout(graceTimer);
      if (closed) return;
    }
    if (child.exitCode === null) this.signalProcessTree(child, "SIGTERM");
    await Promise.race([
      exited,
      new Promise<void>((resolve) => setTimeout(resolve, 1000)),
    ]);
    if (!closed) {
      this.signalProcessTree(child, "SIGKILL");
      await Promise.race([
        exited,
        new Promise<void>((resolve) => setTimeout(resolve, 1000)),
      ]);
    }
  }

  private isProcessUsable(): boolean {
    return this.isRunning() && (this.process as ChildProcess).stdin !== null;
  }

  private extractBindings(output: string): Record<string, string> {
    // Prolog may print a quoted string over multiple physical lines when the
    // long-lived session's answer formatting is configured for readable JSON.
    // Parse assignment records as blocks instead of dropping every continuation
    // line after the first one (which previously reduced JsonString to "{").
    const blocks: Array<[string, string[]]> = [];
    for (const line of output.split("\n")) {
      const match = line.match(/^([A-Z_][A-Za-z0-9_]*)\s*=\s*(.*)/);
      if (match) blocks.push([match[1] as string, [match[2] as string]]);
      else blocks.at(-1)?.[1].push(line);
    }
    return Object.fromEntries(
      blocks.map(([name, lines]) => [
        name,
        lines.join("\n").trim().replace(/\.$/, "").replace(/,$/, ""),
      ]),
    );
  }

  /** Prefer the structured error term; fall back to text heuristics. */
  private classifyErrorOutput(errorText: string): {
    message: string;
    record?: PrologErrorRecord;
  } {
    const record = extractPrologErrorRecord(errorText);
    if (record) {
      return { message: record.message, record };
    }
    return { message: this.translateError(errorText) };
  }

  private translateError(errorText: string): string {
    // Diagnostic markers intentionally contain words such as `lock` and the
    // audit path. Remove them before classifying the actual Prolog error so a
    // contradiction at the check stage is not mistaken for an audit lock.
    // Preserve only bounded identifiers from the formal existence error. Its
    // context can contain authored dictionaries or query data and is never shown.
    const existence = errorText.match(
      /^__KIBI_ERROR__:error\(existence_error\((key|procedure),([^,()\r\n]+)(?:,|\),)/m,
    );
    if (existence) {
      const [, kind, raw] = existence as unknown as [string, string, string];
      const identifier = raw.trim().replace(/^'([^']+)'$/, "$1");
      if (kind === "key" && /^[A-Za-z][A-Za-z0-9_-]{0,95}$/.test(identifier)) {
        return `Predicate or file not found (missing dictionary key: ${identifier})`;
      }
      if (
        kind === "procedure" &&
        /^(?:[A-Za-z][A-Za-z0-9_]{0,95}:)?[A-Za-z][A-Za-z0-9_]{0,95}\/[0-9]{1,3}$/.test(
          identifier,
        )
      ) {
        return `Predicate or file not found (missing procedure: ${identifier})`;
      }
    }
    const cleanError = errorText.replace(
      /^__KIBI_(?:STAGE|RUNTIME|ERROR)__:[^\r\n]*\r?\n?/gm,
      "",
    );
    if (cleanError.includes("stale_snapshot")) {
      return "KB snapshot is stale; reattach or refresh the runtime before retrying (stale_snapshot)";
    }
    if (
      (cleanError.includes("audit_log") ||
        cleanError.includes("audit.log") ||
        cleanError.includes("Resource temporarily unavailable")) &&
      (cleanError.includes("lock") || cleanError.includes("permission"))
    ) {
      return "Audit journal is locked by another Kibi runtime; restart the stale MCP/CLI session before retrying";
    }
    // SWI-Prolog print_message/2 formats errors as human-readable messages,
    // not raw Prolog terms. Match the actual output format.
    if (
      cleanError.includes("does not exist") &&
      /entity [`'"].+?[`'"]/.test(cleanError)
    ) {
      // SWI-Prolog doubles single quotes in formatted messages: ''REQ-TEST''.
      // The quote runs on both sides stay outside the lazy capture.
      const entityIdMatch = cleanError.match(
        /entity [`'"]+(.+?)[`'"]+ does not exist/,
      );
      const entityId = entityIdMatch?.[1] ?? "unknown";
      if (cleanError.includes("Target entity does not exist")) {
        return `Target entity does not exist: ${entityId}`;
      }
      if (cleanError.includes("Source entity does not exist")) {
        return `Source entity does not exist: ${entityId}`;
      }
      return `Entity does not exist: ${entityId}`;
    }
    if (cleanError.includes("Type error: `relationship' expected")) {
      const relMatch = cleanError.match(/\(Invalid relationship: ([^)]+)\)/);
      const invalidRelationship = relMatch?.[1];
      if (invalidRelationship !== undefined) {
        return `Invalid relationship: ${invalidRelationship.trim()}`;
      }
      return "Invalid relationship type or direction";
    }
    // Fallback: check for raw Prolog error terms (used by other tools)
    if (
      cleanError.includes("existence_error") ||
      cleanError.includes("Unknown procedure")
    ) {
      return "Predicate or file not found";
    }
    if (existence !== null) return "Predicate or file not found";
    if (cleanError.includes("permission_error")) {
      return "Access denied or KB locked";
    }
    if (
      cleanError.includes("syntax_error") ||
      cleanError.includes("Operator expected")
    ) {
      return "Invalid query syntax";
    }
    if (cleanError.includes("timeout_error")) {
      return `Operation exceeded ${this.timeout / 1000}s timeout`;
    }
    const simpleError = (
      cleanError
        .replace(/ERROR:\s*/g, "")
        .replace(/^\*\*.*\*\*$/gm, "")
        .replace(/^\s+/gm, "")
        .split("\n")[0] as string
    ).trim();
    return simpleError || "Unknown error";
  }

  isRunning(): boolean {
    const child = this.process;
    return (
      child !== null &&
      !child.killed &&
      child.exitCode === null &&
      child.signalCode === null
    );
  }

  getPid(): number {
    return this.process?.pid || 0;
  }

  /** Only a started interactive process can be lost. */
  private lostProcessError(): Error {
    return new PrologProcessTerminatedError(
      this.terminationReason ?? "process exited",
    );
  }

  /**
   * Stop the Prolog child. `graceMs` lets the interactive toplevel halt on
   * stdin EOF (running its at_halt hooks) before it is signalled.
   */
  async terminate(options: { graceMs?: number } = {}): Promise<void> {
    if (this.interactiveStarted) {
      this.terminationReason ??= "terminated";
    }
    if (this.terminationPromise) {
      await this.terminationPromise;
      return;
    }

    if (this.onProcessExit) {
      process.off("exit", this.onProcessExit);
      this.onProcessExit = null;
    }

    const current = this.process;
    const oneShots = [...this.oneShotProcesses];
    // start() clears the query buffers of the next process.
    this.process = null;

    this.terminationPromise = (async () => {
      if (current) {
        current.stdin?.end();
        await this.terminateProcessTree(current, options.graceMs);
      }
      await Promise.all(
        oneShots.map((child) => this.terminateProcessTree(child)),
      );
    })();

    try {
      await this.terminationPromise;
    } finally {
      this.terminationPromise = null;
    }
  }
}
// FIX_VERSION_2024_03_06
