import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface PluginClient {
  app: {
    log: (payload: Record<string, unknown>) => Promise<void>;
  };
}

export type LogMetadata = Record<string, unknown>;

let client: PluginClient | null = null;

// Test-only injection point to avoid global console.error spy pollution
// in parallel test runs. Defaults to null (uses real console.error in production).
let _consoleError: typeof console.error | null = null;

export function _setConsoleError(fn: typeof console.error | null): void {
  _consoleError = fn;
}

let logFile: string | null = null;
const LOG_FILE_LIMIT_BYTES = 256 * 1024;

/**
 * The file Kibi's operational messages are also appended to where the host
 * shows no console output (OpenCode 2.x has no `client.app.log`, and the
 * server's stderr is not part of its log file).
 */
export function operationalLogFile(): string {
  return path.join(
    os.tmpdir(),
    `kibi-opencode-${process.getuid?.() ?? "user"}`,
    "kibi-opencode.log",
  );
}

/** Starts appending operational messages to `file`; `null` stops. Starts a fresh file once it passes the size limit. */
export function setLogFile(file: string | null): void {
  logFile = file;
  if (file === null) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (fs.statSync(file).size > LOG_FILE_LIMIT_BYTES) fs.rmSync(file);
  } catch {
    // A missing file is fine; an unwritable one is reported by appendLine staying silent.
  }
}

function appendLine(msg: string): void {
  if (logFile === null) return;
  try {
    fs.appendFileSync(
      logFile,
      `${new Date().toISOString()} [kibi-opencode] ${msg}\n`,
    );
  } catch {
    // The console line above is the report; a log file that cannot be written adds nothing.
  }
}

export function setClient(c: PluginClient): void {
  client = c;
}

export function resetClient(): void {
  client = null;
}

function buildBody(
  level: "info" | "warn" | "error",
  message: string,
  metadata?: LogMetadata,
): Record<string, unknown> {
  return {
    service: "kibi-opencode",
    level,
    message,
    ...(metadata ?? {}),
  };
}

export function info(msg: string, metadata?: LogMetadata): void {
  if (client) {
    void client.app
      .log({
        body: buildBody("info", msg, metadata),
      })
      .catch(() => {
        // Advisory logging stays silent even on transport failure
      });
    return;
  }
  // Fallback when no client is available (e.g. during tests or early init)
}

export function warn(msg: string, metadata?: LogMetadata): void {
  if (client) {
    void client.app
      .log({
        body: buildBody("warn", msg, metadata),
      })
      .catch(() => {
        // Advisory logging stays silent even on transport failure
      });
    return;
  }
  // Fallback when no client is available
}

/**
 * Failure classification contract for kibi-opencode logging.
 *
 * Three categories of failures, each with distinct routing:
 *
 * 1. **Advisory (background maintenance)** — e.g. scheduler sync/check failures,
 *    degraded-mode latches. These are non-blocking and advisory-only.
 *    Route through `errorStructuredOnly()`: emits to `client.app.log()` when
 *    client is bound; completely silent (no console.error) when no client exists.
 *    Advisory noise must never pollute the TUI.
 *
 * 2. **Operational (plugin failures)** — e.g. bootstrap-needed, hook/init failures.
 *    Route through `error()`: always emits to `console.error` for terminal
 *    visibility, plus `client.app.log()` when client is bound.
 *
 * 3. **Authoritative external failures** — git hooks, CLI checks. These are
 *    outside the plugin's logging surface entirely.
 *
 * ## Contract Rules
 *
 * - Once `client` is bound (after `setClient()`), advisory logging MUST use
 *   `errorStructuredOnly()` which routes through `client.app.log()` only.
 * - `errorStructuredOnly()` is completely silent when no client is bound
 *   (no console.error fallback). Advisory failures never pollute the terminal.
 * - `error()` preserves full terminal visibility for operational failures.
 */

export type FailureClassification =
  | "advisory_background"
  | "operational_plugin"
  | "authoritative_external";

export function errorStructuredOnly(msg: string, metadata?: LogMetadata): void {
  if (client) {
    void client.app
      .log({
        body: buildBody("error", msg, metadata),
      })
      .catch(() => {
        // Advisory failures are intentionally silent even on client logging
        // failures — advisory noise must never pollute the TUI or terminal.
      });
    return;
  }
  // No client bound: advisory failures are intentionally silent
  // (no console.error fallback — advisory noise must not pollute TUI)
}

export function error(msg: string, metadata?: LogMetadata): void {
  // Always emit to console for user visibility (operational failures)
  (_consoleError ?? console.error)("[kibi-opencode]", msg);
  appendLine(msg);
  // Also emit to structured logs if client is available
  if (client) {
    void client.app
      .log({
        body: buildBody("error", msg, metadata),
      })
      .catch(() => {
        // Structured log rejection is silent; operational error already reported above
      });
  }
}
