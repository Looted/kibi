import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * The environment variable that turns route tracing on. When it names a
 * directory, every public entrypoint (the CLI binary, an MCP tool call, a host
 * hook) appends one line there, so a test run can show which route it reached.
 * Unset, an entrypoint does one environment lookup and nothing else.
 */
export const ROUTE_TRACE_ENV = "KIBI_ROUTE_TRACE";

/**
 * The file in the trace directory that names the test now running. A test
 * runner's preload writes it before each test and removes it after, so an
 * entry made by setup outside a test carries no test name.
 */
export const CURRENT_TEST_FILE = "current-test";

/** Names, one per line, the test-runner processes that made a trace directory's tests run. */
export const RUNNERS_FILE = "runners";

/** Names, one per line, the tests whose body returned without throwing. */
export const DONE_FILE = "done";

/** Present when a test ran under a modifier such as `failing` or `todo`. */
export const INVERTED_FILE = "inverted";

export type RouteKind = "cli" | "mcp" | "hook";

export type RouteEntry = Readonly<{
  route: RouteKind;
  name: string;
  pid: number;
  /** The test that was running when the route was entered, when one was. */
  test?: string;
}>;

/**
 * Appends the route this process was entered through to the trace directory.
 * Each process writes its own `<pid>.jsonl`, so concurrent processes never
 * interleave a line. A failing trace never fails the route.
 */
export function recordRoute(
  route: RouteKind,
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  pid: number = process.pid,
): void {
  const raw = env[ROUTE_TRACE_ENV];
  if (raw === undefined || raw.trim() === "") return;
  const directory = path.resolve(raw);
  try {
    let test = "";
    try {
      test = readFileSync(path.join(directory, CURRENT_TEST_FILE), "utf8");
    } catch {
      // No test is running: a setup hook or a plain process.
    }
    const entry: RouteEntry =
      test === "" ? { route, name, pid } : { route, name, pid, test };
    appendFileSync(
      path.join(directory, `${pid}.jsonl`),
      `${JSON.stringify(entry)}\n`,
    );
  } catch {
    // Tracing is for tests; the route itself must not depend on it.
  }
}

/** Every entry in a trace directory; a missing directory has none. */
export function readRouteTrace(directory: string): RouteEntry[] {
  const resolved = path.resolve(directory);
  let files: string[];
  try {
    files = readdirSync(resolved).filter((file) => file.endsWith(".jsonl"));
  } catch {
    return [];
  }
  const entries: RouteEntry[] = [];
  for (const file of files.sort()) {
    for (const line of readFileSync(path.join(resolved, file), "utf8").split(
      "\n",
    )) {
      if (line === "") continue;
      try {
        entries.push(JSON.parse(line) as RouteEntry);
      } catch {
        // A torn line from a killed process is not an entry.
      }
    }
  }
  return entries;
}
