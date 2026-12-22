import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRouteTrace } from "@getkibi/agent-core/route-trace";
import * as pluginModule from "../src/plugin.js";
import kibiOpencodePlugin from "../src/plugin.js";

test("each hook of the plugin made by the real entry records the hook route when KIBI_ROUTE_TRACE is set", async () => {
  const workspace = mkdtempSync(join(tmpdir(), "kibi-opencode-trace-ws-"));
  const directory = mkdtempSync(join(tmpdir(), "kibi-opencode-trace-"));
  const previousTrace = process.env.KIBI_ROUTE_TRACE;
  try {
    const hooks = await kibiOpencodePlugin({
      directory: workspace,
      worktree: workspace,
    });
    expect(
      Object.values(hooks).every((hook) => typeof hook === "function"),
    ).toBe(true);
    process.env.KIBI_ROUTE_TRACE = directory;
    await hooks.event?.({ event: { type: "session.start", properties: {} } });
    const entries = readRouteTrace(directory);
    const names = entries.map(({ name }) => name);
    expect(entries.every(({ route }) => route === "hook")).toBe(true);
    expect(names).toContain("opencode:event");
    expect(names.every((name) => name.startsWith("opencode:"))).toBe(true);
  } finally {
    if (previousTrace === undefined) {
      Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
    } else {
      process.env.KIBI_ROUTE_TRACE = previousTrace;
    }
    rmSync(directory, { recursive: true, force: true });
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("the plugin module offers no seam that records a route for hooks it did not make", () => {
  expect(Object.keys(pluginModule).sort()).not.toContain("traceHooks");
});
