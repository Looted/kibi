import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { readRouteTrace } from "@getkibi/agent-core/route-trace";
import { main } from "../src/hook-runner";

describe("the route trace of the antigravity hook runner", () => {
  let previousTrace: string | undefined;
  afterEach(() => {
    if (previousTrace === undefined) {
      Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
    } else {
      process.env.KIBI_ROUTE_TRACE = previousTrace;
    }
  });

  test("main records the hook route when KIBI_ROUTE_TRACE is set", async () => {
    previousTrace = process.env.KIBI_ROUTE_TRACE;
    const directory = mkdtempSync(join(tmpdir(), "kibi-antigravity-trace-"));
    const previous = Object.getOwnPropertyDescriptor(process, "stdin");
    const write = process.stdout.write.bind(process.stdout);
    try {
      process.env.KIBI_ROUTE_TRACE = directory;
      Object.defineProperty(process, "stdin", {
        configurable: true,
        value: Readable.from(["{}"]),
      });
      process.stdout.write = (() => true) as typeof process.stdout.write;
      await main(async () => ({}));
      const routes = readRouteTrace(directory).map(
        ({ route, name }) => `${route}:${name}`,
      );
      expect(routes).toEqual(["hook:antigravity"]);
    } finally {
      process.stdout.write = write;
      if (previous) Object.defineProperty(process, "stdin", previous);
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
