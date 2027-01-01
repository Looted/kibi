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
 * one machine until it sits idle for six hours, or the temporary directory is
 * cleared: its file name is kept in a marker in a folder of the user's own in
 * that directory, which every process of the run finds without help from any
 * agent host. The marker's modification time is the time of the run's latest
 * row.
 */

const MARKER_DIRECTORY = "kibi-diagnostic-runs";
const RUN_FILE_NAME = /^\d{8}T\d{6}Z-[A-Za-z0-9._-]{0,40}-[0-9a-f]{8}\.log$/;
/** A run that has logged nothing for longer than this is over. */
const IDLE_WINDOW_MS = 6 * 60 * 60 * 1000;

/** This process's latest run per marker key, for when no marker can be used. */
const processRuns = new Map<string, { name: string; usedAt: number }>();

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

/** The checkout's name as its run file names carry it. */
function runName(checkout: string): string {
  return path
    .basename(checkout)
    .replace(/[^A-Za-z0-9._-]/g, "-")
    .slice(0, 40);
}

function newRunFileName(checkout: string): string {
  const started = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `${started}-${runName(checkout)}-${randomBytes(4).toString("hex")}.log`;
}

/** The checkout, the folder and the marker key of a workspace's runs. */
function runLocation(workspaceRoot: string, directory: string) {
  const checkout = checkoutRoot(workspaceRoot);
  // A relative folder is read from the checkout, whatever the process's cwd.
  const folder = path.resolve(checkout, directory);
  const key = createHash("sha256")
    .update(`${checkout}\0${folder}`)
    .digest("hex")
    .slice(0, 16);
  return { checkout, folder, key };
}

/**
 * One marker folder per user, as a temporary directory may be shared. Windows
 * has no uid, so the user's name stands in.
 */
function markerDirectory(): string {
  const user =
    process.getuid?.() ??
    os.userInfo().username.replace(/[^A-Za-z0-9._-]/g, "-");
  return path.join(os.tmpdir(), `${MARKER_DIRECTORY}-${user}`);
}

/**
 * The marker folder, if no other user can have put anything in it: a real
 * directory, and where there are uids, this user's and closed to everyone
 * else. Throws otherwise, since anyone could have made a folder of that name.
 */
function trustedMarkerDirectory(): string {
  const directory = markerDirectory();
  // lstat reports a symlink as such, so a link to a directory fails here too.
  const stat = fs.lstatSync(directory);
  const uid = process.getuid?.();
  const shared =
    uid !== undefined && (stat.uid !== uid || (stat.mode & 0o077) !== 0);
  if (!stat.isDirectory() || shared) {
    // Stryker disable next-line StringLiteral: every caller catches this
    throw new Error(`Refusing to use the run marker folder: ${directory}`);
  }
  return directory;
}

/**
 * The newest marker of `key`, or undefined before its first run. Markers are
 * numbered and never replaced, so starting a run after an idle one cannot
 * remove the marker another process has just published. `run` is the file name
 * it holds while that run is live.
 */
function latestMarker(key: string) {
  const prefix = `${key}.`;
  const markers = trustedMarkerDirectory();
  const generations = fs.readdirSync(markers).flatMap((entry) => {
    const number = entry.slice(prefix.length);
    return entry.startsWith(prefix) && /^\d+$/.test(number)
      ? [Number(number)]
      : [];
  });
  if (generations.length === 0) return undefined;
  const generation = Math.max(...generations);
  const file = path.join(markers, `${prefix}${generation}`);
  const held = fs.readFileSync(file, "utf8");
  const idle = Date.now() - fs.statSync(file).mtimeMs;
  // A marker that is not a run file name could point anywhere.
  const live = idle <= IDLE_WINDOW_MS && RUN_FILE_NAME.test(held);
  return { generation, file, run: live ? held : undefined };
}

/** Say that the run of `marker` is logging now. */
function touch(marker: string): void {
  const now = new Date();
  try {
    fs.utimesSync(marker, now, now);
  } catch {
    // A marker this process may read but not touch still names the run.
  }
}

/**
 * The run's file name: the one the live marker holds, or `candidate` when this
 * process is the first of the run. A marker is published by a hard link, so it
 * is never seen half written and only one process can create it.
 */
function sharedRunFileName(key: string, candidate: string): string {
  fs.mkdirSync(markerDirectory(), { recursive: true, mode: 0o700 });
  const latest = latestMarker(key);
  if (latest?.run !== undefined) {
    touch(latest.file);
    return latest.run;
  }
  const generation = latest === undefined ? 0 : latest.generation + 1;
  const marker = path.join(markerDirectory(), `${key}.${generation}`);
  const draft = `${marker}.${process.pid}.${randomBytes(4).toString("hex")}`;
  fs.writeFileSync(draft, candidate, { flag: "wx" });
  try {
    fs.linkSync(draft, marker);
    return candidate;
  } catch {
    const held = fs.readFileSync(marker, "utf8");
    return RUN_FILE_NAME.test(held) ? held : candidate;
  } finally {
    fs.rmSync(draft, { force: true });
  }
}

/** The file of the run that is logging now; naming it keeps the run live. */
function runFilePath(workspaceRoot: string, directory: string): string {
  const { checkout, folder, key } = runLocation(workspaceRoot, directory);
  const candidate = newRunFileName(checkout);
  const now = Date.now();
  let name: string;
  try {
    name = sharedRunFileName(key, candidate);
  } catch {
    // Without a usable marker folder each process is its own run.
    const own = processRuns.get(key);
    name =
      own !== undefined && now - own.usedAt <= IDLE_WINDOW_MS
        ? own.name
        : candidate;
  }
  processRuns.set(key, { name, usedAt: now });
  return path.join(folder, name);
}

/** Where a command reads diagnostic rows back from. */
export type DiagnosticUsageLog = Readonly<{
  /** The log to read, or undefined when no run has written one. */
  file: string | undefined;
  /** What to name when there is nothing to read: the file, or the folder. */
  place: string;
}>;

function liveRun(key: string): string | undefined {
  let latest: ReturnType<typeof latestMarker>;
  try {
    latest = latestMarker(key);
  } catch {
    // No marker folder to read or trust: no run is live.
  }
  return latest?.run;
}

/** The newest run file this checkout's name has in `folder`. */
function newestRunFile(folder: string, checkout: string): string | undefined {
  const name = runName(checkout);
  let entries: string[] | undefined;
  try {
    entries = fs.readdirSync(folder);
  } catch {
    // A folder that is not there or cannot be listed holds no run file.
  }
  // A run file name starts with its start time, then the checkout's name.
  return entries
    ?.filter((entry) => RUN_FILE_NAME.test(entry))
    .filter((entry) => entry.slice(17, -13) === name)
    .sort()
    .at(-1);
}

/**
 * Whether `folder` holds no run file: it is missing, is not a directory, or
 * cannot be read. Writers that cannot create it keep their rows in the
 * workspace.
 */
function unusableFolder(folder: string): boolean {
  try {
    return !fs.statSync(folder).isDirectory();
  } catch {
    return true;
  }
}

/**
 * The log to read back, without starting or extending a run: the live run's
 * file, else the newest one this checkout's name has in the folder.
 */
export function findDiagnosticUsageLog(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): DiagnosticUsageLog {
  const workspaceLog = path.join(workspaceRoot, ".kb", "usage.log");
  const directory = diagnosticDirectory(env);
  const found = (file: string) => ({ file, place: file });
  if (directory === undefined) return found(workspaceLog);
  const { checkout, folder, key } = runLocation(workspaceRoot, directory);
  // Writers keep their rows in the workspace then.
  if (unusableFolder(folder)) return found(workspaceLog);
  const name = liveRun(key) ?? newestRunFile(folder, checkout);
  return name === undefined
    ? { file: undefined, place: folder }
    : found(path.join(folder, name));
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
