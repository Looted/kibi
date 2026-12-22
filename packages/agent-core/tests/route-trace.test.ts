import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path, { join } from "node:path";
import {
  DONE_FILE,
  INVERTED_FILE,
  ROUTE_TRACE_ENV,
  RUNNERS_FILE,
  readRouteTrace,
  recordRoute,
} from "../src/route-trace";

const made: string[] = [];
function temp(): string {
  const directory = mkdtempSync(join(tmpdir(), "kibi-route-trace-test-"));
  made.push(directory);
  return directory;
}
afterEach(() => {
  for (const directory of made.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("the route trace", () => {
  test("names the variable a test run sets", () => {
    expect(ROUTE_TRACE_ENV).toBe("KIBI_ROUTE_TRACE");
  });

  test("names the files a test runner's preload leaves beside the entries", () => {
    expect([RUNNERS_FILE, DONE_FILE, INVERTED_FILE]).toEqual([
      "runners",
      "done",
      "inverted",
    ]);
  });

  test("writes nothing while the variable is unset or empty", () => {
    const directory = temp();
    recordRoute("cli", "sync", {});
    recordRoute("cli", "sync", { KIBI_ROUTE_TRACE: "" });
    expect(readdirSync(directory)).toEqual([]);
    expect(readRouteTrace(directory)).toEqual([]);
  });

  test("appends one line per entry to the file of its process", () => {
    const directory = temp();
    const env = { KIBI_ROUTE_TRACE: directory };
    recordRoute("cli", "sync", env, 11);
    recordRoute("mcp", "kb_query", env, 11);
    recordRoute("hook", "claude", env, 12);
    expect(readdirSync(directory).sort()).toEqual(["11.jsonl", "12.jsonl"]);
    expect(readRouteTrace(directory)).toEqual([
      { route: "cli", name: "sync", pid: 11 },
      { route: "mcp", name: "kb_query", pid: 11 },
      { route: "hook", name: "claude", pid: 12 },
    ]);
  });

  test("names the test that was running when the route was entered", () => {
    const directory = temp();
    const env = { KIBI_ROUTE_TRACE: directory };
    recordRoute("cli", "before", env, 1);
    writeFileSync(join(directory, "current-test"), "suite case");
    recordRoute("cli", "during", env, 1);
    expect(readRouteTrace(directory)).toEqual([
      { route: "cli", name: "before", pid: 1 },
      { route: "cli", name: "during", pid: 1, test: "suite case" },
    ]);
  });

  test("a trace directory that does not exist is left alone, not created", () => {
    const directory = join(temp(), "missing", "deeper");
    recordRoute("cli", "sync", { KIBI_ROUTE_TRACE: directory }, 3);
    expect(existsSync(directory)).toBe(false);
  });

  test("uses the environment and pid of this process by default", () => {
    const directory = temp();
    const previous = process.env.KIBI_ROUTE_TRACE;
    process.env.KIBI_ROUTE_TRACE = directory;
    try {
      recordRoute("cli", "status");
    } finally {
      if (previous === undefined) {
        Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
      } else {
        process.env.KIBI_ROUTE_TRACE = previous;
      }
    }
    expect(readRouteTrace(directory)).toEqual([
      { route: "cli", name: "status", pid: process.pid },
    ]);
  });

  test("resolves a relative KIBI_ROUTE_TRACE path against the working directory", () => {
    const directory = temp();
    const relative = path.relative(process.cwd(), directory);
    recordRoute("cli", "status", { KIBI_ROUTE_TRACE: relative }, 21);
    expect(readRouteTrace(relative)).toEqual([
      { route: "cli", name: "status", pid: 21 },
    ]);
  });

  test("a trace that cannot be written never fails the route", () => {
    const directory = temp();
    const blocker = join(directory, "file");
    writeFileSync(blocker, "x");
    expect(() =>
      recordRoute("cli", "sync", { KIBI_ROUTE_TRACE: join(blocker, "sub") }),
    ).not.toThrow();
  });

  test("a missing directory, a blank line and a torn line read as no entry", () => {
    const directory = temp();
    expect(readRouteTrace(join(directory, "gone"))).toEqual([]);
    writeFileSync(
      join(directory, "5.jsonl"),
      `\n{"route":"cli","name":"a","pid":5}\n{"route":"cl`,
    );
    writeFileSync(join(directory, "ignored.txt"), "x");
    expect(readRouteTrace(directory)).toEqual([
      { route: "cli", name: "a", pid: 5 },
    ]);
  });
});
