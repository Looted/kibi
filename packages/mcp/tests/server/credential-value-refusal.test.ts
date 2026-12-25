// executable_for TEST-knowledge-write-credential-values
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { getSpec, upsertSpec } from "@getkibi/runtime";
import type { PrologPort, RuntimeOperationSpec } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import {
  appendUsageLogLine,
  classifyDiagnosticError,
  deriveDiagnosticFields,
  extractToolCallPayload,
  initializeDiagnosticMode,
} from "../../src/diagnostics.js";
import { createMcpRuntime } from "../../src/runtime/mcp-runtime.js";
import type { ToolsRuntime } from "../../src/server/tools.js";
import { addTool } from "../../src/server/tools.js";

type Handler = (args: Record<string, unknown>) => Promise<{
  content: { type: string; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}>;

// Built from parts so that no scanner reads this file as holding a key.
const KEY = ["sk_live_", "4eC39HqLyjWZ", "pTzXq81LmA"].join("");

/** The registered handler of one write tool, logging through the real sink. */
function register(spec: unknown): Handler {
  const operation = spec as RuntimeOperationSpec<
    Record<string, unknown>,
    unknown
  > & { businessInputSchema: Record<string, unknown> };
  let wrapped: Handler | undefined;
  const server = {
    registerTool: (_name: string, _config: unknown, handler: Handler) => {
      wrapped = handler;
    },
  } as unknown as McpServer;
  const port: PrologPort = {
    query: async () => ({ success: true, bindings: {} }),
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
  };
  const runtime = {
    diagnosticModeEnabled: () => true,
    appendUsageLogLine,
    classifyDiagnosticError,
    deriveDiagnosticFields,
    extractToolCallPayload,
    tools: [],
    activeBranchName: () => "main",
    ensureProlog: async () => ({}),
    resetProlog: async () => {},
    inFlightRequests: () => new Map<string, Promise<unknown>>(),
    isShuttingDown: () => false,
    prologProcess: () => null,
    operationRuntime: createMcpRuntime<unknown>({
      workspaceRoot: "/workspace",
      activeBranchName: () => "main",
      attachedBranchKbPath: () => null,
      refreshAttachedBranchStamp: async () => {},
      ensureProlog: async () => ({}),
      adaptProlog: () => port,
    }),
  } as unknown as ToolsRuntime<unknown>;
  addTool(
    server,
    operation.name,
    "d",
    { type: "object" },
    (async () => undefined) as never,
    runtime,
    operation,
    undefined,
    undefined,
    operation.businessInputSchema,
  );
  if (!wrapped) throw new Error("not registered");
  return wrapped;
}

const directory = mkdtempSync(path.join(tmpdir(), "kibi-mcp-secret-"));
const LOG = path.join(directory, "usage.log");
const before = {
  path: process.env.KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH,
  mode: process.env.KIBI_MCP_DIAGNOSTIC_MODE,
};
beforeAll(() => {
  process.env.KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH = LOG;
  initializeDiagnosticMode(true);
});
afterAll(() => {
  initializeDiagnosticMode(false);
  for (const [key, value] of [
    ["KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH", before.path],
    ["KIBI_MCP_DIAGNOSTIC_MODE", before.mode],
  ] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(directory, { recursive: true, force: true });
});

describe("MCP writes that hold a secret value", () => {
  test.each([
    [
      upsertSpec,
      {
        type: "req",
        id: "REQ-deploy-key",
        properties: {
          title: "Deploy",
          status: "open",
          semantic_text: `The job must send ${KEY}.`,
        },
      },
      "REQ-deploy-key: properties.semantic_text",
    ],
    [
      getSpec("kb_record"),
      {
        statement: `The job must send ${KEY}.`,
        why: "Reason not stated",
        saidBy: "agent",
        code: [{ file: "src/deploy.ts", symbol: "deploy" }],
      },
      "statement",
    ],
  ])(
    "answer as a refusal that names the field and not the value",
    async (spec, input, field) => {
      rmSync(LOG, { force: true });

      const answer = await register(spec)(input);
      const logged = readFileSync(LOG, "utf8");

      expect(answer.isError).toBe(true);
      const error = answer.structuredContent.error as {
        code: string;
        message: string;
        retryable: boolean;
      };
      expect(error.code).toBe("CREDENTIAL_VALUE_IN_KNOWLEDGE");
      expect(error.retryable).toBe(false);
      expect(error.message).toContain(field);
      expect(JSON.stringify(answer)).not.toContain(KEY);
      expect(logged).not.toContain(KEY);
      expect(logged).toContain('"error_category":"credential_value_refused"');
      expect(logged).not.toContain("handler_error");
    },
  );
});

test("the refusal is logged as a validation refusal in fixed words", () => {
  const fields = classifyDiagnosticError(
    new Error("Knowledge write refused (CREDENTIAL_VALUE_IN_KNOWLEDGE): x"),
  );

  expect(fields).toMatchObject({
    error_category: "credential_value_refused",
    error_stage: "validation",
    error_summary:
      "The write holds a secret value; write <redacted> in its place.",
  });
});
