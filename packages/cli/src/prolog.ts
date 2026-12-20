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
import { getKbPlPathOverride, isPrologDebugEnabled } from "./env.js";
import { kibiPackageVersions } from "./package-versions.js";
import { writePerformanceTraceEvent } from "./performance-trace.js";
import { escapeAtom } from "./prolog/codec.js";
import {
  type PrologErrorRecord,
  extractPrologErrorRecord,
} from "./prolog/error-terms.js";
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

const importMetaDir = path.dirname(fileURLToPath(import.meta.url));
/** The error of a query whose goal has no solution (plain failure, not an engine error). */
export const QUERY_NO_SOLUTION_MESSAGE = "Query failed";

const DEFAULT_PROLOG_OUTPUT_MAX_BUFFER_BYTES = 8 * 1024 * 1024;
const PROLOG_OUTPUT_OVERFLOW_ERROR =
  "Query exceeded bounded Prolog output capacity (ENOBUFS); narrow the operation or reduce stored entity size";
const INTERACTIVE_QUERY_FRAME_END = "__KIBI_QUERY_FRAME_END__";
/**
 * Everything SWI prints for the frame goal: the marker, then the toplevel's
 * own answer to `writeln/1`. That answer arrives in later writes, so a frame
 * counts as complete only once it has been read too. A query resolved on the
 * marker alone left those bytes in flight while its caller answered over a
 * socket, and Bun can then drop the pipe's one-shot readiness event and
 * never read the Prolog child again.
 */
const INTERACTIVE_QUERY_FRAME_TERMINATOR = `${INTERACTIVE_QUERY_FRAME_END}\ntrue.\n\n`;
/**
 * Written to stderr by the frame goal just before the stdout marker. SWI
 * writes a query's diagnostics before the frame goal runs, so once this line
 * has been read the query's stderr is complete. Waiting for it makes the
 * answer independent of which pipe the event loop happens to read first.
 */
const INTERACTIVE_QUERY_STDERR_END = "__KIBI_QUERY_STDERR_END__";
const INTERACTIVE_QUERY_STDERR_TERMINATOR = `${INTERACTIVE_QUERY_STDERR_END}\n`;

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

export class PrologProcess {
  private process: ChildProcess | null = null;
  private explicitSwiplPath: string | undefined;
  private readonly swiplResolver: () => ResolvedSwipl;
  private timeout: number;
  private readonly saveAfterWrites: boolean;
  // start() resets these before any output can arrive.
  private outputBuffer!: string;
  private outputBufferBytes!: number;
  private outputOverflowed!: boolean;
  private errorBuffer!: string;
  private errorBufferBytes!: number;
  private decodeOutput = utf8ChunkDecoder();
  private decodeError = utf8ChunkDecoder();
  private cache: Map<string, QueryResult> = new Map();
  private interactiveQueryTail: Promise<void> = Promise.resolve();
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
  /** Wake hook of the in-flight interactive query, run when output arrives. */
  private outputWaiter: (() => void) | null = null;

  constructor(options: PrologOptions = {}) {
    this.explicitSwiplPath = options.swiplPath || undefined;
    this.swiplResolver = options.swiplResolver ?? (() => resolveSwipl());
    this.timeout = options.timeout || 30000;
    this.saveAfterWrites = options.saveAfterWrites !== false;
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
    this.interactiveStarted = true;
    this.terminationReason = null;
    this.invalidateCache();
    const runtime = runtimeIdentity();
    this.process = spawn(
      launch.bin,
      [
        "-g",
        `${PROLOG_UTF8_STREAMS_GOAL}, use_module('${escapeAtom(kbPath)}'), use_module(library(semweb/rdf_db)), set_prolog_flag(answer_write_options, [max_depth(0), quoted(true)]), ${this.pageBytesFlagGoal()}`,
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
    this.decodeOutput = utf8ChunkDecoder();
    this.decodeError = utf8ChunkDecoder();

    if (!this.process.stdout || !this.process.stderr || !this.process.stdin) {
      throw new Error("Failed to spawn Prolog process");
    }

    this.process.stdout.on("data", (chunk: Buffer) => {
      this.appendOutputChunk(chunk);
    });

    this.process.stderr.on("data", (chunk: Buffer) => {
      this.appendErrorChunk(chunk);
    });

    // A write racing the child's death (native crash, external kill) fails
    // asynchronously with EPIPE. Unhandled, that error event crashes the
    // whole host (the engine daemon); record the loss instead so the owner
    // sees needsRestart() and the in-flight query reports the termination.
    const child = this.process;
    this.process.stdin.on("error", (error: NodeJS.ErrnoException) => {
      if (this.process === child) {
        this.terminationReason ??= `stdin ${error.code ?? "error"}`;
      }
    });

    this.process.stdin.write("true.\n");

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

      // Each query clears the buffers before it starts.
      if (this.outputBuffer.includes("true.")) return;

      // The checks above run once more after the last pause, so a late
      // error still fails the start.
      if (Date.now() - start >= maxStartWait) return;

      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  async query(goal: string | string[]): Promise<QueryResult> {
    // A lost interactive session must fail before any cached answer is served.
    if (!this.useOneShotMode && this.needsRestart()) {
      throw this.lostProcessError();
    }

    const isSingleGoal = typeof goal === "string";
    const goalKey = isSingleGoal ? goal : null;
    const cacheable = goalKey !== null && this.isCacheableGoal(goalKey);

    // Only cacheable goals are ever stored, and a goal list is never a key.
    const cacheLookupStartedAt =
      process.env.KIBI_PERF_TIMINGS === "1" ? performance.now() : null;
    const cachedResult = this.cache.get(goal as string);
    if (cachedResult) {
      if (cacheLookupStartedAt !== null) {
        writePerformanceTraceEvent({
          kind: "prolog-process-cache-hit",
          durationMs: performance.now() - cacheLookupStartedAt,
        });
      }
      return cachedResult;
    }

    if (this.useOneShotMode) {
      const oneShotResult = await this.queryOneShot(goal);
      // Compound goals are read-after-write sensitive, so keep them out of the
      // cache to mirror the interactive path and let later reads observe
      // same-session writes (e.g. kb_status freshness after a file lands).
      const isBatchGoal =
        isSingleGoal && /^\s*\(/.test(this.normalizeGoal(goal));
      const shouldCache = cacheable && !isBatchGoal;
      if (!shouldCache && oneShotResult.success) {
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
      return this.query(batchGoal);
    }

    if (!this.isProcessUsable()) {
      // Keep the low-level PrologPort useful for isolated callers that only
      // need a single read (and for legacy unit fixtures).  Normal CLI/MCP
      // runtimes provide an EngineClient, while explicitly attached callers
      // call start() and stay interactive; this fallback never participates
      // in the engine-backed workflow. A started process that was lost has
      // already been refused above.
      return this.execOneShot(goal as string, this.attachedKbPath);
    }

    const runInteractiveQuery = async (): Promise<QueryResult> => {
      this.clearQueryBuffers();

      const debug = isPrologDebugEnabled();
      const normalizedGoal = this.normalizeGoal(goal as string);
      const goalLabel = this.goalLabel(normalizedGoal);
      const shouldPersist =
        this.saveAfterWrites &&
        this.isMutatingGoal(normalizedGoal) &&
        !normalizedGoal.includes("kb_save") &&
        !normalizedGoal.includes("kb_commit_upsert");
      const goalWithPersistence = shouldPersist
        ? `(${normalizedGoal}, kb_save)`
        : normalizedGoal;
      // Report the thrown term structurally ahead of SWI's human-readable
      // print_message output. Built-ins only, so the wrapper works against
      // any installed kibi-core version.
      const errorReport = `(write(user_error, '__KIBI_ERROR__:'), write_term(user_error, _E, [quoted(true), max_depth(8)]), nl(user_error), print_message(error, _E), fail)`;
      const wrappedGoal = /^once\s*\(/.test(goalWithPersistence)
        ? `catch(${goalWithPersistence}, _E, ${errorReport})`
        : `catch(once((${goalWithPersistence})), _E, ${errorReport})`;
      const start = Date.now();
      const child = this.process as ChildProcess;

      if (debug) {
        console.error(`[prolog debug] start query: ${goalLabel}`);
      }

      (child.stdin as NodeJS.WritableStream).write(
        `${wrappedGoal}.\nwriteln(user_error, '${INTERACTIVE_QUERY_STDERR_END}'), writeln('${INTERACTIVE_QUERY_FRAME_END}').\n`,
      );

      return new Promise((resolve, reject) => {
        let pollTimer: NodeJS.Timeout | undefined;
        const settle = (): void => {
          clearTimeout(timeoutId);
          clearTimeout(pollTimer);
          this.outputWaiter = null;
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

        // Only an unsettled query polls or wakes, so this runs unsettled.
        const checkResult = () => {
          if (this.outputOverflowed) {
            settle();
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
          if (!this.isProcessUsable()) {
            settle();
            this.terminationReason ??= `process exited during query: ${goalLabel}`;
            resolve({
              success: false,
              bindings: {},
              error: "Query interrupted because the Prolog process terminated",
            });
            return;
          }
          // The stderr frame end is transport, not a diagnostic.
          const diagnostics = this.errorBuffer.replace(
            INTERACTIVE_QUERY_STDERR_TERMINATOR,
            "",
          );
          if (diagnostics.includes("ERROR")) {
            settle();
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

          const frameEnd = this.outputBuffer.indexOf(
            INTERACTIVE_QUERY_FRAME_TERMINATOR,
          );
          if (
            frameEnd >= 0 &&
            this.errorBuffer.includes(INTERACTIVE_QUERY_STDERR_TERMINATOR)
          ) {
            settle();
            const framedOutput = this.outputBuffer.slice(0, frameEnd);
            if (/(?:^|\n)(?:false|fail)\.\s*$/.test(framedOutput)) {
              resolve({
                success: false,
                bindings: {},
                error: QUERY_NO_SOLUTION_MESSAGE,
              });
              return;
            }
            const result = {
              success: true,
              bindings: this.extractBindings(framedOutput),
            };
            // Treat any batch/compound goal as non-cacheable to preserve
            // read-after-write consistency. A batch goal is produced when
            // query(string[]) rewrites its inputs into "(goal1, goal2, ...)"
            // which isCacheableGoal() would otherwise mis-classify as cacheable.
            const isBatchGoal = /^\s*\(/.test(normalizedGoal);
            const shouldCache = cacheable && !isBatchGoal;
            if (!shouldCache) {
              this.invalidateCache();
            }
            if (shouldCache) {
              this.cache.set(goalKey as string, result);
            }
            if (debug) {
              console.error(
                `[prolog debug] query success: ${goalLabel} elapsed=${(Date.now() - start) / 1000}s`,
              );
            }
            resolve(result);
            return;
          }

          // The poll still owns every state an output wake does not decide:
          // a diagnostic without its answer frame, or a process that died.
          // A poll clears its own timer before it checks again.
          pollTimer = setTimeout(() => {
            checkResult();
          }, 50);
        };

        // Output wakes act only once both frame ends (or an overflow) have
        // arrived: the stderr marker proves the diagnostics are complete and
        // the stdout terminator proves the answer is. Anything earlier is
        // left to the poll, keeping classification unchanged while a
        // finished query no longer waits out a 50 ms poll interval.
        const frameSeen = this.markerScanner(
          () => this.outputBuffer,
          INTERACTIVE_QUERY_FRAME_TERMINATOR,
        );
        const stderrEndSeen = this.markerScanner(
          () => this.errorBuffer,
          INTERACTIVE_QUERY_STDERR_TERMINATOR,
        );
        const wake = (): void => {
          if ((frameSeen() && stderrEndSeen()) || this.outputOverflowed) {
            checkResult();
          }
        };
        this.outputWaiter = wake;
        checkResult();
      });
    };

    const previousQuery = this.interactiveQueryTail;
    let releaseQuery!: () => void;
    this.interactiveQueryTail = new Promise<void>((resolve) => {
      releaseQuery = resolve;
    });

    await previousQuery;
    const tracingEnabled = process.env.KIBI_PERF_TIMINGS === "1";
    let roundTripStartedAt: number | null = null;
    try {
      if (!this.isProcessUsable()) {
        throw this.lostProcessError();
      }
      if (tracingEnabled) roundTripStartedAt = performance.now();
      return await runInteractiveQuery();
    } finally {
      if (roundTripStartedAt !== null) {
        writePerformanceTraceEvent({
          kind: "prolog-round-trip",
          durationMs: performance.now() - roundTripStartedAt,
        });
      }
      releaseQuery();
    }
  }

  /** Execute a group of goals as one transaction and one durable save. */
  async queryBatch(goals: readonly string[]): Promise<QueryResult> {
    return this.query([...goals]);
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
    this.outputBuffer = "";
    this.outputBufferBytes = 0;
    this.outputOverflowed = false;
    this.errorBuffer = "";
    this.errorBufferBytes = 0;
  }

  // After an overflow the query fails and the process is stopped, so
  // nothing more is read: the remaining bytes are never kept.
  private appendOutputChunk(chunk: Buffer): void {
    if (this.outputBufferBytes + chunk.byteLength > this.maxOutputBytes) {
      this.outputOverflowed = true;
      return;
    }
    this.outputBuffer += this.decodeOutput(chunk);
    this.outputBufferBytes += chunk.byteLength;
    this.wakeOutputWaiter();
  }

  // The stderr frame end can be read after the stdout one, so stderr wakes
  // the query too.
  private appendErrorChunk(chunk: Buffer): void {
    if (this.errorBufferBytes + chunk.byteLength > this.maxOutputBytes) {
      this.outputOverflowed = true;
      return;
    }
    this.errorBuffer += this.decodeError(chunk);
    this.errorBufferBytes += chunk.byteLength;
    this.wakeOutputWaiter();
  }

  /**
   * Report whether `marker` has appeared in a growing buffer, searching only
   * text that a previous call could not have seen in full. Once found, the
   * answer stays true.
   */
  private markerScanner(read: () => string, marker: string): () => boolean {
    let found = false;
    let scanFrom = 0;
    return () => {
      const text = read();
      found ||= text.indexOf(marker, scanFrom) >= 0;
      // rationale: scanning from a later offset only skips text already
      // searched; scanning from 0 finds the same marker.
      // Stryker disable next-line MethodExpression
      scanFrom = Math.max(0, text.length - marker.length);
      return found;
    };
  }

  /**
   * Notify the in-flight query that output arrived. The waiter runs as a
   * microtask of the pipe callback, never from setImmediate: when Bun drives
   * the loop from a nested promise wait (as bun:test's expect().resolves and
   * expect().rejects do), microtasks queued by an immediate callback are not
   * drained until some unrelated timer fires, so the query's caller would
   * resume up to a second late. Ordering against stderr needs no deferral,
   * since the waiter acts only once both pipes carried their frame ends.
   * Output between queries has no waiter.
   */
  private wakeOutputWaiter(): void {
    queueMicrotask(() => {
      this.outputWaiter?.();
    });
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
