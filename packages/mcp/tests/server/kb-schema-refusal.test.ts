import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { SUPPORTED_KB_SCHEMA_VERSION } from "@getkibi/agent-core/kb-schema";
import type { PrologPort } from "@getkibi/cli/operations/runtime-types";
import type { RuntimeOperationSpec } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { createMcpRuntime } from "../../src/runtime/mcp-runtime.js";
import {
  type ToolsRuntime,
  addTool,
  isKbSchemaExemptTool,
  kbSchemaRefusalResult,
} from "../../src/server/tools.js";

type Handler = (args: Record<string, unknown>) => Promise<{
  content: { type: string; text: string }[];
  structuredContent: {
    status: string;
    error: { code: string; message: string; retryable: boolean };
    diagnostics: unknown[];
  };
  isError?: boolean;
}>;

const NEWER = SUPPORTED_KB_SCHEMA_VERSION + 1;
const MESSAGE = `This knowledge base uses Kibi schema ${NEWER}, but this Kibi supports schema ${SUPPORTED_KB_SCHEMA_VERSION} at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.`;

let workspace: string;
let previousWorkspace: string | undefined;

function writeManifest(schemaVersion: number): void {
  mkdirSync(path.join(workspace, ".kb"), { recursive: true });
  writeFileSync(
    path.join(workspace, ".kb", "manifest.json"),
    JSON.stringify({
      manifestVersion: 1,
      schemaVersion,
      semanticAdvisorBackfill: "not_applicable",
    }),
  );
}

beforeEach(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-schema-"));
  previousWorkspace = process.env.KIBI_WORKSPACE;
  process.env.KIBI_WORKSPACE = workspace;
});

afterEach(() => {
  if (previousWorkspace === undefined) {
    Reflect.deleteProperty(process.env, "KIBI_WORKSPACE");
  } else {
    process.env.KIBI_WORKSPACE = previousWorkspace;
  }
  rmSync(workspace, { recursive: true, force: true });
});

function workingTools(): ToolsRuntime<unknown> {
  return {
    diagnosticModeEnabled: () => false,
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
      adaptProlog: (): PrologPort => ({
        query: async () => ({ success: true, bindings: {} }),
        nextSolution: async () => null,
        save: async () => ({ success: true, bindings: {} }),
      }),
    }),
  } as unknown as ToolsRuntime<unknown>;
}

function tools(touched: string[]): ToolsRuntime<unknown> {
  const touch = (what: string) => () => {
    touched.push(what);
    throw new Error(`${what} must not run`);
  };
  return {
    diagnosticModeEnabled: () => false,
    tools: [],
    ensureProlog: touch("ensureProlog"),
    resetProlog: touch("resetProlog"),
    inFlightRequests: touch("inFlightRequests"),
    isShuttingDown: () => false,
    prologProcess: () => null,
    operationRuntime: {
      open: touch("open"),
    },
  } as unknown as ToolsRuntime<unknown>;
}

function register(
  name: string,
  executed: string[],
  touched: string[],
  withSpec = true,
  working = false,
): Handler {
  let wrapped: Handler | undefined;
  const server = {
    registerTool: (_name: string, _config: unknown, h: Handler) => {
      wrapped = h;
    },
  } as unknown as McpServer;
  const spec: RuntimeOperationSpec<Record<string, unknown>, unknown> = {
    name,
    effects: ["kb-read"],
    requiresProlog: false,
    execute: async () => {
      executed.push(name);
      return { ok: true };
    },
  };
  addTool(
    server,
    name,
    "d",
    { type: "object" },
    (async () => {
      executed.push(name);
      return { content: [{ type: "text", text: "handler ran" }] };
    }) as never,
    working ? workingTools() : tools(touched),
    withSpec ? spec : undefined,
  );
  if (!wrapped) throw new Error("not registered");
  return wrapped;
}

describe("a KB written by a newer Kibi", () => {
  test("is refused before any session or store work", async () => {
    writeManifest(NEWER);
    const executed: string[] = [];
    const touched: string[] = [];
    const result = await register(
      "kb_search",
      executed,
      touched,
    )({
      query: "anything",
    });
    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe(
      `Tool kb_search failed: [KB_SCHEMA_NEWER] ${MESSAGE}`,
    );
    expect(result.structuredContent.status).toBe("error");
    expect(result.structuredContent.error).toEqual({
      code: "KB_SCHEMA_NEWER",
      message: MESSAGE,
      retryable: false,
    });
    expect(executed).toEqual([]);
    expect(touched).toEqual([]);
  });

  test("is refused for a tool that has no operation spec too", async () => {
    writeManifest(NEWER);
    const executed: string[] = [];
    const result = await register("kb_job_status", executed, [], false)({});
    expect(result.isError).toBe(true);
    expect(result.structuredContent.error.code).toBe("KB_SCHEMA_NEWER");
    expect(executed).toEqual([]);
  });

  test("is checked on each call, so a pulled upgrade or downgrade shows", async () => {
    const executed: string[] = [];
    const call = register("kb_search", executed, [], true, true);
    writeManifest(SUPPORTED_KB_SCHEMA_VERSION);
    expect((await call({})).isError).not.toBe(true);
    expect(executed).toEqual(["kb_search"]);

    writeManifest(NEWER);
    expect((await call({})).isError).toBe(true);
    expect(executed).toEqual(["kb_search"]);

    writeManifest(SUPPORTED_KB_SCHEMA_VERSION);
    expect((await call({})).isError).not.toBe(true);
    expect(executed).toEqual(["kb_search", "kb_search"]);
  });

  test("still lets kb_skills answer", async () => {
    writeManifest(NEWER);
    const executed: string[] = [];
    const result = await register("kb_skills", executed, [], true, true)({});
    expect(result.isError).not.toBe(true);
    expect(executed).toEqual(["kb_skills"]);
  });

  test("exempts kb_skills only", () => {
    expect(isKbSchemaExemptTool("kb_skills")).toBe(true);
    for (const name of [
      "kb_status",
      "kb_check",
      "kb_upsert",
      "kb_job_status",
    ]) {
      expect(isKbSchemaExemptTool(name)).toBe(false);
    }
  });

  test("keeps the workspace notice of a call answered from another workspace", () => {
    const notice = {
      code: "workspace_mismatch",
      severity: "warning",
      message: "answered elsewhere",
      detail: {
        requested: "/other",
        resolved: null,
        answeredFrom: "/here",
        reason: "unavailable",
      },
    } as const;
    const result = kbSchemaRefusalResult(
      "kb_status",
      undefined,
      MESSAGE,
      notice,
    );
    expect(result.structuredContent).toMatchObject({
      status: "error",
      diagnostics: [notice],
    });
  });

  test("a tool without a spec is refused as a local read that never ran", () => {
    expect(
      kbSchemaRefusalResult("kb_status", undefined, "newer KB", undefined),
    ).toStrictEqual({
      content: [
        {
          type: "text",
          text: "Tool kb_status failed: [KB_SCHEMA_NEWER] newer KB",
        },
      ],
      structuredContent: {
        kibiProtocol: 1,
        operation: "kb_status",
        resultVersion: "kibi.kb_status.v1",
        status: "error",
        data: null,
        effects: [{ kind: "local-read", status: "not_applicable" }],
        diagnostics: [],
        nextActions: [],
        error: {
          code: "KB_SCHEMA_NEWER",
          message: "newer KB",
          retryable: false,
        },
      },
      isError: true,
    });
  });
});
