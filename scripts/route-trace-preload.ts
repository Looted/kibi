/**
 * Preloaded by the changeset claims ledger into the `bun test` run of a linked
 * test (`bun test --preload`). It makes `test` and `it` name the running test
 * in the trace directory while its body runs, so a route entered by a setup
 * hook or between tests is not counted for the linked test.
 */
import * as real from "bun:test";
import { mock } from "bun:test";
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CURRENT_TEST_FILE,
  ROUTE_TRACE_ENV,
} from "../packages/agent-core/src/route-trace.ts";
import { markTests } from "./route-trace-marker.ts";

const directory = process.env[ROUTE_TRACE_ENV];
if (directory !== undefined && directory !== "") {
  const file = join(directory, CURRENT_TEST_FILE);
  const files = {
    set: (name: string) =>
      name === "" ? rmSync(file, { force: true }) : writeFileSync(file, name),
  };
  const patched = {
    ...real,
    test: markTests(real.test, files),
    it: markTests(real.it, files),
  };
  mock.module("bun:test", () => ({ ...patched, default: patched }));
}
