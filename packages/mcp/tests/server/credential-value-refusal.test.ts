// executable_for TEST-knowledge-write-credential-values
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { KbRejection, getSpec, upsertSpec } from "@getkibi/runtime";
import type { PrologPort, RuntimeOperationSpec } from "@getkibi/runtime";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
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
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

type Handler = (args: Record<string, unknown>) => Promise<{
  content: { type: string; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}>;

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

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

async function assertRefused(
  spec: unknown,
  input: Record<string, unknown>,
  field: string,
): Promise<void> {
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
}

describe("MCP writes that hold a secret value", () => {
  test("an upsert is answered as a refusal that names the field and not the value", () =>
    assertRefused(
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
    ));

  test("a record is answered as a refusal that names the field and not the value", () =>
    assertRefused(
      getSpec("kb_record"),
      {
        statement: `The job must send ${KEY}.`,
        why: "Reason not stated",
        saidBy: "agent",
        code: [{ file: "src/deploy.ts", symbol: "deploy" }],
      },
      "statement",
    ));
});

/** An operation that only fails, with a message that quotes what was sent. */
function failing(error: unknown): Handler {
  return register({
    ...upsertSpec,
    execute: async () => {
      throw error;
    },
  });
}

describe("an MCP failure that quotes an issued key", () => {
  const input = { type: "req", id: "REQ-a", properties: { title: "x" } };

  test("is answered and thrown without the key", async () => {
    const coded = await failing(
      new KbRejection("VALIDATION_FAILED", `No entity ${KEY} exists.`),
    )(input);
    expect(coded.content[0]?.text).toContain("No entity <redacted> exists.");
    expect(JSON.stringify(coded)).not.toContain(KEY);

    await expect(
      failing(new Error(`No entity ${KEY} exists.`))(input),
    ).rejects.toThrow("No entity <redacted> exists.");
    await expect(failing("plain")(input)).rejects.toThrow(
      "Tool kb_upsert failed: plain",
    );
  });
});

test("the kibi-mcp server refuses an upsert and a record that hold a secret value", async () => {
  const workspace = mkdtempSync(path.join(tmpdir(), "kibi-mcp-secret-server-"));
  const env = isolatedMcpSandboxEnv() as Record<string, string>;
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, { cwd: workspace, env, stdio: "pipe" });
  const client = new Client({ name: "secrets", version: "1.0.0" });
  try {
    run("git", ["init", "-q", "-b", "main"]);
    run("node", [KIBI_CLI, "init", "--no-hooks"]);
    await client.connect(
      new StdioClientTransport({
        command: "node",
        args: [KIBI_MCP],
        cwd: workspace,
        env,
      }),
    );

    for (const [name, args] of [
      [
        "kb_upsert",
        {
          type: "req",
          id: "REQ-deploy-key",
          properties: { title: `Sends ${KEY}`, status: "open" },
        },
      ],
      [
        "kb_record",
        {
          statement: `The job must send ${KEY}.`,
          why: "Reason not stated",
          saidBy: "agent",
          code: [{ file: "src/deploy.ts", symbol: "deploy" }],
        },
      ],
    ] as const) {
      const answer = await client.callTool({ name, arguments: args });

      expect(answer.isError).toBe(true);
      expect(answer.structuredContent).toMatchObject({
        error: { code: "CREDENTIAL_VALUE_IN_KNOWLEDGE" },
      });
      expect(JSON.stringify(answer)).not.toContain(KEY);
    }
  } finally {
    await client.close();
    rmSync(workspace, { recursive: true, force: true });
  }
}, 120_000);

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
