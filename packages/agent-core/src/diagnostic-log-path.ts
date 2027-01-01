import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Where diagnostic usage rows go, shared by the MCP server, the CLI and the
 * host hooks, and by the commands that read the log back.
 *
 * By default that is `<workspace>/.kb/usage.log`. `KIBI_DIAGNOSTIC_DIR` moves
 * it to a folder that outlives the checkout, with one file per run, so runs
 * sharing the folder never write to the same file. A run is one checkout on
 * one machine session: its file name is kept in a marker in the temporary
 * directory, which every process of the run finds without help from any agent
 * host.
 */

const MARKER_DIRECTORY = "kibi-diagnostic-runs";
const RUN_FILE_NAME = /^\d{8}T\d{6}Z-[A-Za-z0-9._-]{0,40}-[0-9a-f]{8}\.log$/;

/** This process's run file per checkout and folder. */
const runFiles = new Map<string, string>();

/** The folder `KIBI_DIAGNOSTIC_DIR` names, or undefined when it names none. */
export function diagnosticDirectory(
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  return env.KIBI_DIAGNOSTIC_DIR?.trim() || undefined;
}

/** What `KIBI_DIAGNOSTIC_RUN_KIND` says this run is for, `normal` if unsaid. */
export function diagnosticRunKind(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env.KIBI_DIAGNOSTIC_RUN_KIND?.trim() || "normal";
}

function realPath(directory: string): string {
  try {
    return fs.realpathSync(directory);
  } catch {
    return path.resolve(directory);
  }
}

/**
 * The checkout holding `workspaceRoot` (the nearest directory with a `.git`
 * entry), so a call from a subdirectory belongs to the same run.
 */
function checkoutRoot(workspaceRoot: string): string {
  const start = realPath(workspaceRoot);
  let current = start;
  while (!fs.existsSync(path.join(current, ".git"))) {
    const parent = path.dirname(current);
    if (parent === current) return start;
    current = parent;
  }
  return current;
}

function newRunFileName(checkout: string): string {
  const started = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const name = path
    .basename(checkout)
    .replace(/[^A-Za-z0-9._-]/g, "-")
    .slice(0, 40);
  return `${started}-${name}-${randomBytes(4).toString("hex")}.log`;
}

/**
 * The run's file name: the one the marker holds, or `candidate` when this
 * process is the first of the run. The marker is published by a hard link, so
 * it is never seen half written and only one process can create it.
 */
function sharedRunFileName(key: string, candidate: string): string {
  const markers = path.join(os.tmpdir(), MARKER_DIRECTORY);
  const marker = path.join(markers, key);
  const draft = `${marker}.${process.pid}.${randomBytes(4).toString("hex")}`;
  try {
    fs.mkdirSync(markers, { recursive: true });
    fs.writeFileSync(draft, candidate, { flag: "wx" });
    try {
      fs.linkSync(draft, marker);
      return candidate;
    } catch {
      const held = fs.readFileSync(marker, "utf8");
      // A marker that is not a run file name could point anywhere.
      return RUN_FILE_NAME.test(held) ? held : candidate;
    } finally {
      fs.rmSync(draft, { force: true });
    }
  } catch {
    // Without a usable temporary directory each process is its own run.
    return candidate;
  }
}

function runFilePath(workspaceRoot: string, directory: string): string {
  const checkout = checkoutRoot(workspaceRoot);
  // A relative folder is read from the checkout, whatever the process's cwd.
  const folder = path.resolve(checkout, directory);
  const key = createHash("sha256")
    .update(`${checkout}\0${folder}`)
    .digest("hex")
    .slice(0, 16);
  let name = runFiles.get(key);
  if (name === undefined) {
    name = sharedRunFileName(key, newRunFileName(checkout));
    runFiles.set(key, name);
  }
  return path.join(folder, name);
}

/**
 * The file this run's diagnostic rows go to. Never throws: a folder that
 * cannot be created leaves the rows in `.kb/usage.log`.
 */
export function resolveDiagnosticUsageLogPath(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const workspaceLog = path.join(workspaceRoot, ".kb", "usage.log");
  const directory = diagnosticDirectory(env);
  if (directory === undefined) return workspaceLog;
  const file = runFilePath(workspaceRoot, directory);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  } catch {
    return workspaceLog;
  }
  return file;
}

/**
 * The run's id (its file's name without `.log`), or undefined when
 * `KIBI_DIAGNOSTIC_DIR` is unset and there are no per-run files.
 */
export function diagnosticRunId(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const directory = diagnosticDirectory(env);
  return directory === undefined
    ? undefined
    : path.basename(runFilePath(workspaceRoot, directory), ".log");
}

/** The run fields every diagnostic row carries, from all writers. */
export function diagnosticRunFields(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): { run_kind: string; run_id?: string } {
  const runId = diagnosticRunId(workspaceRoot, env);
  return {
    run_kind: diagnosticRunKind(env),
    ...(runId === undefined ? {} : { run_id: runId }),
  };
}

/**
 * Append one row. A failed write to a configured folder is dropped, so a
 * shared folder that went away never fails the call being logged.
 */
export function appendDiagnosticLine(
  file: string,
  line: string,
  env: NodeJS.ProcessEnv = process.env,
): void {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, line);
  } catch (error) {
    if (diagnosticDirectory(env) === undefined) throw error;
  }
}
