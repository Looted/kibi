import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRouteTrace } from "@getkibi/agent-core/route-trace";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { addTool } from "../../src/server/tools.js";
import type { ToolsRuntime } from "../../src/server/tools.js";

const directory = mkdtempSync(join(tmpdir(), "kibi-mcp-trace-"));
afterEach(() => {
  Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
});

test("a tool call records the mcp route with the tool name", async () => {
  let call: ((args: Record<string, unknown>) => Promise<unknown>) | undefined;
  const server = {
    registerTool: (_name: string, _config: unknown, handler: typeof call) => {
      call = handler;
    },
  } as unknown as McpServer;
  const runtime = {
    diagnosticModeEnabled: () => false,
    isShuttingDown: () => true,
    inFlightRequests: () => new Map(),
    tools: [],
  } as unknown as ToolsRuntime<unknown>;
  addTool(
    server,
    "kb_traced",
    "d",
    { type: "object" },
    async () => ({}) as never,
    runtime,
  );
  process.env.KIBI_ROUTE_TRACE = directory;
  try {
    await call?.({}).catch(() => undefined);
  } finally {
    Reflect.deleteProperty(process.env, "KIBI_ROUTE_TRACE");
  }
  const routes = readRouteTrace(directory).map(
    ({ route, name }) => `${route}:${name}`,
  );
  rmSync(directory, { recursive: true, force: true });
  expect(routes).toEqual(["mcp:kb_traced"]);
});
