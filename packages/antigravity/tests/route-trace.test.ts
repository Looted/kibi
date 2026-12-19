import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { readRouteTrace } from "@getkibi/agent-core/route-trace";
import { main } from "../src/hook-runner";

describe("the route trace of the antigravity hook runner", () => {
  const directory = mkdtempSync(join(tmpdir(), "kibi-antigravity-trace-"));
  afterEach(() => {
    Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
  });

  test("main records the hook route when KIBI_ROUTE_TRACE is set", async () => {
    process.env.KIBI_ROUTE_TRACE = directory;
    const previous = Object.getOwnPropertyDescriptor(process, "stdin");
    const write = process.stdout.write.bind(process.stdout);
    Object.defineProperty(process, "stdin", {
      configurable: true,
      value: Readable.from(["{}"]),
    });
    process.stdout.write = (() => true) as typeof process.stdout.write;
    try {
      await main(async () => ({}));
    } finally {
      process.stdout.write = write;
      if (previous) Object.defineProperty(process, "stdin", previous);
      Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
    }
    const routes = readRouteTrace(directory).map(
      ({ route, name }) => `${route}:${name}`,
    );
    rmSync(directory, { recursive: true, force: true });
    expect(routes).toEqual(["hook:antigravity"]);
  });
});
