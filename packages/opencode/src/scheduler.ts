import { type ExecException, exec } from "node:child_process";
import path from "node:path";
import { KB_SCHEMA_NEWER_CODE } from "@getkibi/agent-core/kb-schema";
import type { KibiConfig } from "./config.js";
import { shouldHandleFile } from "./file-filter.js";
import * as logger from "./logger.js";

export type TimeoutHandle = ReturnType<typeof setTimeout>;

export interface SyncRunMetadata {
  reason: string;
  worktree: string;
  filePath?: string;
  debounceWindowMs: number;
  durationMs: number;
  exitCode: number;
  checkExitCode?: number;
  checkRules?: string[];
  /** Operational sync.failed observability only. */
  syncCommand?: string;
  syncStdout?: string;
  syncStderr?: string;
  syncErrorMessage?: string;
}

export type SyncRunnerResult = {
  exitCode: number;
  syncCommand?: string;
  syncStdout?: string;
  syncStderr?: string;
  syncErrorMessage?: string;
};

export type SyncRunner = (worktree: string) => Promise<SyncRunnerResult>;

export type CheckRunner = (
  worktree: string,
  rules: string[],
) => Promise<{
  readonly exitCode: number;
  readonly stdout?: string | undefined;
  readonly stderr?: string | undefined;
}>;

export interface SchedulerOptions {
  worktree: string;
  config: KibiConfig;
  runSync?: SyncRunner;
  runCheck?: CheckRunner;
  now?: () => number;
  setTimeoutFn?: (fn: () => void, ms: number) => TimeoutHandle;
  clearTimeoutFn?: (handle: TimeoutHandle) => void;
  onRunComplete?: (meta: SyncRunMetadata) => void;
  enableToolExecuteAfterHint?: boolean;
}

export type PendingTrigger = {
  reason: string;
  filePath?: string | undefined;
  checkRules?: string[] | undefined;
};

export interface SyncScheduler {
  scheduleSync(reason: string, filePath?: string, checkRules?: string[]): void;
  onFileEdited(filePath: string): void;
  onToolExecuteAfter(reason?: string): void;
  flush(): Promise<void>;
  dispose(): void;
}

class WorktreeSyncScheduler implements SyncScheduler {
  private readonly worktree: string;
  private readonly now: () => number;
  private readonly setTimeoutFn: (fn: () => void, ms: number) => TimeoutHandle;
  private readonly clearTimeoutFn: (handle: TimeoutHandle) => void;
  private readonly runSync: SyncRunner;
  private readonly runCheck: CheckRunner;
  private config: KibiConfig;
  private readonly onRunComplete: ((meta: SyncRunMetadata) => void) | undefined;
  private readonly explicitToolAfterHint: boolean;

  private timer: TimeoutHandle | null = null;
  private inFlight = false;
  private pending: PendingTrigger | null = null;
  private trailing: PendingTrigger | null = null;
  private flushWaiters: Array<() => void> = [];

  constructor(opts: SchedulerOptions) {
    this.worktree = path.resolve(opts.worktree);
    this.config = opts.config;
    this.now = opts.now ?? Date.now;
    this.setTimeoutFn = opts.setTimeoutFn ?? setTimeout;
    this.clearTimeoutFn = opts.clearTimeoutFn ?? clearTimeout;
    this.runSync = opts.runSync ?? runKibiSync;
    this.runCheck = opts.runCheck ?? runKibiCheck;
    this.onRunComplete = opts.onRunComplete;
    this.explicitToolAfterHint = Boolean(opts.enableToolExecuteAfterHint);
  }

  scheduleSync(reason: string, filePath?: string, checkRules?: string[]): void {
    if (!this.config.sync.enabled) return;

    // Treat file.created, file.edited, and file.deleted same relevance-wise
    const isFileLifecycle =
      reason === "file.edited" ||
      reason === "file.created" ||
      reason === "file.deleted";
    if (isFileLifecycle) {
      if (!filePath) return;
      if (!shouldHandleFile(filePath, this.worktree)) return;
    }

    this.pending = { reason, filePath, checkRules };
    if (this.timer) this.clearTimeoutFn(this.timer);
    this.timer = this.setTimeoutFn(() => {
      this.timer = null;
      this.flushPending();
    }, this.config.sync.debounceMs);
  }

  onFileEdited(filePath: string): void {
    this.scheduleSync("file.edited", filePath);
  }

  onToolExecuteAfter(reason = "tool.execute.after"): void {
    // With the explicit hint the host reports edits itself, so tool calls
    // never schedule a sync; otherwise only compat mode listens to them.
    if (this.explicitToolAfterHint) return;
    if (this.config.prompt.hookMode !== "compat") return;

    // The tool call restarts the debounce window and is still inside it, so
    // only a negative window lets it through.
    if (this.config.sync.debounceMs >= 0) return;

    this.scheduleSync(reason);
  }

  async flush(): Promise<void> {
    // A disabled scheduler never has a timer or pending trigger, so it is idle.
    if (this.timer) {
      this.clearTimeoutFn(this.timer);
      this.timer = null;
    }

    this.flushPending();

    if (this.isIdle()) {
      return;
    }

    await new Promise<void>((resolve) => {
      this.flushWaiters.push(resolve);
    });
  }

  dispose(): void {
    if (this.timer) {
      this.clearTimeoutFn(this.timer);
      this.timer = null;
    }
    const waiters = this.flushWaiters.splice(0);
    for (const waiter of waiters) {
      waiter();
    }
  }

  private flushPending(): void {
    if (!this.pending) return;
    const trigger = this.pending;
    this.pending = null;

    if (this.inFlight) {
      this.trailing = trigger;
      return;
    }

    this.startRun(trigger);
  }

  private async startRun(trigger: PendingTrigger): Promise<void> {
    this.inFlight = true;
    const startedAt = this.now();

    logger.info(
      `sync.started ${JSON.stringify({
        reason: trigger.reason,
        worktree: this.worktree,
        filePath: trigger.filePath,
        debounceWindowMs: this.config.sync.debounceMs,
      })}`,
    );

    let syncExitCode = 0;
    let checkExitCode: number | undefined;
    let checkRules: string[] | undefined;
    let syncCommand: string | undefined;
    let syncStdout: string | undefined;
    let syncStderr: string | undefined;
    let syncErrorMessage: string | undefined;

    try {
      const syncResult = await this.runSync(this.worktree);
      syncExitCode = syncResult.exitCode;
      syncCommand = syncResult.syncCommand;
      syncStdout = syncResult.syncStdout;
      syncStderr = syncResult.syncStderr;
      syncErrorMessage = syncResult.syncErrorMessage;

      // Run targeted checks if sync succeeded and rules specified
      if (
        syncExitCode === 0 &&
        trigger.checkRules &&
        trigger.checkRules.length > 0
      ) {
        checkRules = trigger.checkRules;
        logger.info(`check.started ${JSON.stringify({ rules: checkRules })}`);
        const checkResult = await this.runCheck(this.worktree, checkRules);
        checkExitCode = checkResult.exitCode;
        if (checkExitCode !== 0) {
          logger.errorStructuredOnly(
            `check.failed ${JSON.stringify({ rules: checkRules, exitCode: checkExitCode })}`,
          );
        } else {
          logger.info(
            `check.succeeded ${JSON.stringify({ rules: checkRules })}`,
          );
          logAdvisoryQualityDiagnostics(
            checkRules,
            checkResult.stdout,
            checkResult.stderr,
          );
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      syncExitCode = 1;
      syncErrorMessage = message;
    } finally {
      this.emitCompletion(
        trigger,
        startedAt,
        syncExitCode,
        checkExitCode,
        checkRules,
        truncateSyncOutput(syncStdout),
        truncateSyncOutput(syncStderr),
        syncErrorMessage,
        syncCommand,
      );
      this.inFlight = false;

      const trailing = this.trailing;
      if (trailing) {
        this.trailing = null;
        void this.startRun({
          ...trailing,
          reason: `${trailing.reason}.trailing`,
        });
      }

      this.resolveFlushWaitersIfIdle();
    }
  }

  private isIdle(): boolean {
    return !this.inFlight && !this.timer && !this.pending && !this.trailing;
  }

  private resolveFlushWaitersIfIdle(): void {
    if (!this.isIdle()) return;
    const waiters = this.flushWaiters.splice(0);
    for (const waiter of waiters) {
      waiter();
    }
  }

  private emitCompletion(
    trigger: PendingTrigger,
    startedAt: number,
    exitCode: number,
    checkExitCode?: number,
    checkRules?: string[],
    syncStdout?: string,
    syncStderr?: string,
    syncErrorMessage?: string,
    syncCommand?: string,
  ): void {
    const durationMs = Math.max(0, this.now() - startedAt);
    // A ".trailing" suffix never changes the reason's prefix.
    const isSmartEnforcementSync =
      trigger.reason.startsWith("smart-enforcement.");
    // The CLI refuses a KB a newer Kibi wrote: that is not an advisory
    // background failure, so it is always logged (with the CLI's message).
    const refusedByNewerSchema =
      syncStderr?.includes(KB_SCHEMA_NEWER_CODE) === true;
    const meta: SyncRunMetadata = {
      reason: trigger.reason,
      worktree: this.worktree,
      debounceWindowMs: this.config.sync.debounceMs,
      durationMs,
      exitCode,
      ...(trigger.filePath !== undefined ? { filePath: trigger.filePath } : {}),
      ...(checkExitCode !== undefined ? { checkExitCode } : {}),
      ...(checkRules !== undefined ? { checkRules } : {}),
      ...(syncStdout !== undefined ? { syncStdout } : {}),
      ...(syncStderr !== undefined ? { syncStderr } : {}),
      ...(syncErrorMessage !== undefined ? { syncErrorMessage } : {}),
      ...(syncCommand !== undefined ? { syncCommand } : {}),
    };

    if (exitCode === 0) {
      logger.info(`sync.succeeded ${JSON.stringify(meta)}`);
    } else if (isSmartEnforcementSync && !refusedByNewerSchema) {
      logger.errorStructuredOnly(`sync.failed ${JSON.stringify(meta)}`);
    } else {
      logger.error(`sync.failed ${JSON.stringify(meta)}`);
    }

    this.onRunComplete?.(meta);
  }
}

const TRUNCATE_LIMIT = 4000;
const TRUNCATE_SUFFIX = "\n...[truncated]";

function truncateSyncOutput(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (value.length > TRUNCATE_LIMIT) {
    return value.slice(0, TRUNCATE_LIMIT) + TRUNCATE_SUFFIX;
  }
  return value;
}

/** The result of a `kibi sync` that exited with an error. */
export function syncFailureResult(
  error: Pick<ExecException, "code" | "signal" | "message">,
  stdout: string,
  stderr: string,
): SyncRunnerResult {
  const truncatedOut = truncateSyncOutput(stdout);
  const truncatedErr = truncateSyncOutput(stderr);
  const signal = error.signal ? ` (signal: ${error.signal})` : "";
  const errorMessage = error.message
    ? `${error.message}${signal}`
    : signal || undefined;
  return {
    exitCode: typeof error.code === "number" ? error.code : 1,
    syncCommand: "kibi sync",
    ...(truncatedOut !== undefined ? { syncStdout: truncatedOut } : {}),
    ...(truncatedErr !== undefined ? { syncStderr: truncatedErr } : {}),
    ...(errorMessage ? { syncErrorMessage: errorMessage } : {}),
  };
}

// Background sync runner: uses default sync (no --refresh-symbol-coordinates)
// to avoid writing committed coordinate artifacts during automatic background execution.
async function runKibiSync(worktree: string): Promise<SyncRunnerResult> {
  return new Promise((resolve) => {
    try {
      exec("kibi sync", { cwd: worktree }, (error, stdout, stderr) => {
        resolve(
          error
            ? syncFailureResult(error, stdout, stderr)
            : { exitCode: 0, syncCommand: "kibi sync" },
        );
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      resolve({
        exitCode: 1,
        syncCommand: "kibi sync",
        syncErrorMessage: message,
      });
    }
  });
}

async function runKibiCheck(
  worktree: string,
  rules: string[],
): ReturnType<CheckRunner> {
  return new Promise((resolve) => {
    const rulesArg = rules.join(",");
    exec(
      `kibi check --rules ${rulesArg} --format json`,
      { cwd: worktree },
      (error, stdout, stderr) => {
        resolve({
          // A check killed by a signal has no numeric code and still failed.
          exitCode: error
            ? typeof error.code === "number"
              ? error.code
              : 1
            : 0,
          stdout: truncateSyncOutput(stdout),
          stderr: truncateSyncOutput(stderr),
        });
      },
    );
  });
}

type AdvisoryQualityDiagnostic = {
  readonly id: string;
  readonly severity: string;
  readonly blocking: boolean;
  readonly message: string;
};

function logAdvisoryQualityDiagnostics(
  rules: readonly string[],
  stdout: string | undefined,
  stderr: string | undefined,
): void {
  const diagnostics = parseQualityDiagnostics(stdout, stderr).filter(
    (diagnostic) => !diagnostic.blocking,
  );
  if (diagnostics.length === 0) return;

  const severityCounts = new Map<string, number>();
  for (const diagnostic of diagnostics) {
    severityCounts.set(
      diagnostic.severity,
      (severityCounts.get(diagnostic.severity) ?? 0) + 1,
    );
  }

  const first = diagnostics[0] as AdvisoryQualityDiagnostic;

  logger.warn(
    `check.advisory_quality ${JSON.stringify({
      rules,
      count: diagnostics.length,
      ...Object.fromEntries(severityCounts),
      firstId: first.id,
      firstMessage: first.message,
    })}`,
  );
}

function parseQualityDiagnostics(
  stdout: string | undefined,
  stderr: string | undefined,
): AdvisoryQualityDiagnostic[] {
  for (const output of [stdout, stderr]) {
    const candidates = qualityDiagnosticList(parseJson(output));
    if (!Array.isArray(candidates)) continue;
    const diagnostics = candidates.flatMap(
      (candidate) => parseQualityDiagnostic(candidate) ?? [],
    );
    if (diagnostics.length > 0) return diagnostics;
  }
  return [];
}

function parseJson(output: string | undefined): unknown {
  try {
    // A missing or blank stream throws like any other non-JSON output.
    // rationale: the catch below only returns undefined, which an emptied
    // block also returns, so its mutant cannot be observed.
    // Stryker disable BlockStatement
    return JSON.parse(output as string);
  } catch {
    // Not JSON: the stream has no diagnostics.
    return undefined;
  }
}

// rationale: ends the catch-block exemption of parseJson.
// Stryker restore BlockStatement
function qualityDiagnosticList(value: unknown): unknown {
  if (!isRecord(value)) return undefined;
  const structuredContent = value.structuredContent;
  return isRecord(structuredContent)
    ? structuredContent.qualityDiagnostics
    : value.qualityDiagnostics;
}

function parseQualityDiagnostic(
  value: unknown,
): AdvisoryQualityDiagnostic | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const severity = value.severity;
  const blocking = value.blocking;
  const message = value.message;
  if (
    typeof id !== "string" ||
    typeof severity !== "string" ||
    typeof blocking !== "boolean" ||
    typeof message !== "string"
  ) {
    return null;
  }
  return { id, severity, blocking, message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createSyncScheduler(opts: SchedulerOptions): SyncScheduler {
  return new WorktreeSyncScheduler(opts);
}
