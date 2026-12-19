import { appendFileSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * The environment variable that turns route tracing on. When it names a
 * directory, every public entrypoint (the CLI binary, an MCP tool call, a host
 * hook) appends one line there, so a test run can show which route it reached.
 * Unset, an entrypoint does one environment lookup and nothing else.
 */
export const ROUTE_TRACE_ENV = "KIBI_ROUTE_TRACE";

export type RouteKind = "cli" | "mcp" | "hook";

export type RouteEntry = Readonly<{
  route: RouteKind;
  name: string;
  pid: number;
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
  const directory = env[ROUTE_TRACE_ENV];
  if (directory === undefined || directory === "") return;
  try {
    mkdirSync(directory, { recursive: true });
    const entry: RouteEntry = { route, name, pid };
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
  let files: string[];
  try {
    files = readdirSync(directory).filter((file) => file.endsWith(".jsonl"));
  } catch {
    return [];
  }
  const entries: RouteEntry[] = [];
  for (const file of files.sort()) {
    for (const line of readFileSync(path.join(directory, file), "utf8").split(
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
