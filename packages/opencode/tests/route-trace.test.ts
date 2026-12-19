import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRouteTrace } from "@getkibi/agent-core/route-trace";
import { traceHooks } from "../src/plugin.js";

test("each hook of the plugin records the hook route when KIBI_ROUTE_TRACE is set", async () => {
  const directory = mkdtempSync(join(tmpdir(), "kibi-opencode-trace-"));
  const calls: unknown[][] = [];
  const hooks = traceHooks({
    "chat.message": async (...args: unknown[]) => {
      calls.push(args);
    },
    event: async () => undefined,
    notAHook: "kept",
  } as never) as Record<string, unknown>;
  expect(hooks.notAHook).toBe("kept");
  process.env.KIBI_ROUTE_TRACE = directory;
  try {
    await (hooks["chat.message"] as (...a: unknown[]) => Promise<void>)(1, 2);
    await (hooks.event as () => Promise<void>)();
  } finally {
    Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
  }
  const names = readRouteTrace(directory).map(({ name }) => name);
  rmSync(directory, { recursive: true, force: true });
  expect(calls).toEqual([[1, 2]]);
  expect(names).toEqual(["opencode:chat.message", "opencode:event"]);
});
