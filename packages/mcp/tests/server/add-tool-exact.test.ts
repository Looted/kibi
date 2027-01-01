import { afterEach, describe, expect, mock, test } from "bun:test";
import type { PrologPort } from "@getkibi/runtime";
import type { RuntimeOperationSpec } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { createMcpRuntime } from "../../src/runtime/mcp-runtime.js";
import type { ToolsRuntime } from "../../src/server/tools.js";
import {
  _resetNoGitAdvisoryForTests,
  addTool,
  budgetedToolResult,
  sessionNoGitNotice,
} from "../../src/server/tools.js";
import {
  type WorkspaceMismatchDiagnostic,
  type WorkspaceRouter,
  setWorkspaceRouter,
} from "../../src/server/workspace-router.js";

type Handler = (args: Record<string, unknown>) => Promise<{
  content: { type: string; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}>;

const TIMEOUT_ENV = "KIBI_MCP_TOOL_TIMEOUT_MS";
const previousTimeout = process.env[TIMEOUT_ENV];
afterEach(() => {
  setWorkspaceRouter(undefined);
  if (previousTimeout === undefined)
    Reflect.deleteProperty(process.env, TIMEOUT_ENV);
  else process.env[TIMEOUT_ENV] = previousTimeout;
});

function runtime(overrides: Partial<ToolsRuntime<unknown>> = {}) {
  const usage: Record<string, unknown>[] = [];
  const base = {
    diagnosticModeEnabled: () => false,
    appendUsageLogLine: (entry: Record<string, unknown>) => {
      usage.push(entry);
    },
    classifyDiagnosticError: (error: unknown) => ({
      error_name: "Error",
      error_message: error instanceof Error ? error.message : String(error),
      error_category: "handler_error",
      error_stage: "handler",
      error_summary: "failed",
    }),
    deriveDiagnosticFields: () => ({ result_summary: "summary" }),
    extractToolCallPayload: (args: Record<string, unknown>) => ({
      businessArgs: args,
      telemetry: null,
    }),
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
    ...overrides,
  } as unknown as ToolsRuntime<unknown>;
  return { runtime: base, usage };
}

function register(
  name: string,
  handler: (args: Record<string, unknown>) => Promise<unknown>,
  tools: ToolsRuntime<unknown>,
  spec?: RuntimeOperationSpec<Record<string, unknown>, unknown>,
): Handler {
  let wrapped: Handler | undefined;
  const server = {
    registerTool: (_name: string, _config: unknown, h: Handler) => {
      wrapped = h;
    },
  } as unknown as McpServer;
  addTool(server, name, "d", { type: "object" }, handler as never, tools, spec);
  if (!wrapped) throw new Error("not registered");
  return wrapped;
}

describe("addTool search trace", () => {
  // Registers a tool whose operation records the trace it was handed and, as
  // the search does, writes into it.
  async function call(name: string, diagnostic: boolean) {
    const traces: unknown[] = [];
    const { runtime: tools, usage } = runtime({
      diagnosticModeEnabled: () => diagnostic,
    });
    await register(name, async () => ({}), tools, {
      name,
      effects: ["local-read"],
      requiresProlog: false,
      execute: async (_input, context) => {
        const trace = context.searchTrace;
        traces.push(trace);
        if (trace) trace.normalizedQuery = "asked words";
        return { ok: true };
      },
    })({ query: "q" });
    return { trace: traces[0], rows: usage };
  }

  test("a diagnostic kb_search collects a trace and its row carries it", async () => {
    const { trace, rows } = await call("kb_search", true);
    expect(trace).toStrictEqual({ normalizedQuery: "asked words" });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.search_inputs).toStrictEqual({
      normalized_query: "asked words",
      source_locations: [],
    });
  });

  test("another diagnostic tool collects none and writes no search fields", async () => {
    const { trace, rows } = await call("kb_query", true);
    expect(trace).toBeUndefined();
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toHaveProperty("search_inputs");
  });

  test("a kb_search outside diagnostic mode collects none", async () => {
    const { trace, rows } = await call("kb_search", false);
    expect(trace).toBeUndefined();
    expect(rows).toStrictEqual([]);
  });
});

describe("addTool, exact", () => {
  test("without a router the routing-only workspaceRoot is dropped, except for kb_check", async () => {
    const seen: Record<string, unknown>[] = [];
    const handler = async (args: Record<string, unknown>) => {
      seen.push(args);
      return { ok: true };
    };
    const { runtime: tools } = runtime();
    await register("kb_query", handler, tools)({ workspaceRoot: "/w", q: 1 });
    await register("kb_check", handler, tools)({ workspaceRoot: "/w", q: 2 });
    await register("kb_query", handler, tools)({ q: 3 });
    expect(seen).toStrictEqual([
      { q: 1 },
      { workspaceRoot: "/w", q: 2 },
      { q: 3 },
    ]);
  });

  test("a routing notice is appended to the result diagnostics", async () => {
    const notice: WorkspaceMismatchDiagnostic = {
      code: "workspace_mismatch",
      severity: "warning",
      message: "answered elsewhere",
      detail: {
        requested: "/a",
        resolved: null,
        answeredFrom: "/b",
        reason: "not_a_kibi_workspace",
      },
    };
    setWorkspaceRouter({
      route: async (_name: string, args: Record<string, unknown>) => ({
        kind: "local",
        args,
        notice,
      }),
    } as unknown as WorkspaceRouter);
    const { runtime: tools } = runtime();
    const result = await register(
      "kb_query",
      async () => ({ ok: true }),
      tools,
    )({});
    const diagnostics = result.structuredContent.diagnostics as unknown[];
    expect(diagnostics.at(-1)).toStrictEqual(notice);
  });

  test("a write meant for another workspace is refused, not applied here", async () => {
    const notice: WorkspaceMismatchDiagnostic = {
      code: "workspace_mismatch",
      severity: "warning",
      message: "answered elsewhere",
      detail: {
        requested: "/a",
        resolved: null,
        answeredFrom: "/b",
        reason: "not_a_kibi_workspace",
      },
    };
    setWorkspaceRouter({
      route: async (_name: string, args: Record<string, unknown>) => ({
        kind: "local",
        args,
        notice,
      }),
    } as unknown as WorkspaceRouter);
    const { runtime: tools } = runtime();
    let ran = false;
    const spec = {
      name: "kb_review_firm_edit",
      effects: ["workspace-read", "workspace-write"],
      requiresProlog: false,
      execute: async () => {
        ran = true;
        return { content: [], structuredContent: {} };
      },
    } as unknown as RuntimeOperationSpec<Record<string, unknown>, unknown>;
    await expect(
      register(
        "kb_review_firm_edit",
        async () => ({ ok: true }),
        tools,
        spec,
      )({}),
    ).rejects.toThrow(
      "kb_review_firm_edit writes, so it was not run in /b for the requested workspace /a (not_a_kibi_workspace).",
    );
    expect(ran).toBe(false);
  });

  test("only a write is refused for another workspace: a read is answered here", async () => {
    const notice: WorkspaceMismatchDiagnostic = {
      code: "workspace_mismatch",
      severity: "warning",
      message: "answered elsewhere",
      detail: {
        requested: "/a",
        resolved: null,
        answeredFrom: "/b",
        reason: "not_a_kibi_workspace",
      },
    };
    setWorkspaceRouter({
      route: async (_name: string, args: Record<string, unknown>) => ({
        kind: "local",
        args,
        notice,
      }),
    } as unknown as WorkspaceRouter);
    const { runtime: tools } = runtime();
    const specWith = (effects: string[]) =>
      ({
        name: "kb_query",
        effects,
        requiresProlog: false,
        execute: async () => ({ content: [], structuredContent: {} }),
      }) as unknown as RuntimeOperationSpec<Record<string, unknown>, unknown>;
    const run = (effects: string[]) =>
      register(
        "kb_query",
        async () => ({ ok: true }),
        tools,
        specWith(effects),
      )({});
    await expect(run(["workspace-read"])).resolves.toBeDefined();
    await expect(run(["kb-read", "workspace-read"])).resolves.toBeDefined();
    await expect(run(["kb-write"])).rejects.toThrow(
      "writes, so it was not run",
    );
    await expect(run(["workspace-write"])).rejects.toThrow(
      "writes, so it was not run",
    );
  });

  test("a result cut to the budget reports the cut and how to page on", async () => {
    const { runtime: tools } = runtime();
    const rows = Array.from({ length: 80 }, (_, index) => ({
      id: `REQ-${index}`,
      type: "req",
      title: "x".repeat(1000),
    }));
    const result = await register(
      "kb_query",
      async () => ({ entities: rows, count: rows.length, total: rows.length }),
      tools,
    )({});
    const codes = (
      result.structuredContent.diagnostics as { code: string }[]
    ).map((diagnostic) => diagnostic.code);
    expect(codes).toContain("RESULT_TRUNCATED");
    expect(
      (result.structuredContent.nextActions as unknown[]).length,
    ).toBeGreaterThan(0);
  });

  test("a result that is not an operation result is fitted from empty content", () => {
    const spec = { name: "kb_query", effects: ["kb-read"] } as never;
    const raw = { entities: [], count: 0 };
    const { fitted, result } = budgetedToolResult(spec, {}, raw);
    expect(fitted.result.content).toStrictEqual([]);
    expect(result).toStrictEqual(fitted.result.structuredContent);
  });

  test("the outside-Git advisory is given once per store until it is reset", () => {
    const diagnostic = {
      code: "no_git_repository",
      detail: { storePath: "/reset-store" },
    } as never;
    _resetNoGitAdvisoryForTests();
    expect(sessionNoGitNotice("kb_query", diagnostic)).toBe(diagnostic);
    expect(sessionNoGitNotice("kb_query", diagnostic)).toBeUndefined();
    _resetNoGitAdvisoryForTests();
    expect(sessionNoGitNotice("kb_query", diagnostic)).toBe(diagnostic);
    _resetNoGitAdvisoryForTests();
  });

  test("a coded error answers with the coded error envelope", async () => {
    const { runtime: tools } = runtime();
    const failure = Object.assign(new Error("ignored"), {
      name: "OperationError",
      code: "VALIDATION_FAILED",
      detail: "the payload is bad",
      retryable: false,
    });
    const result = await register(
      "kb_query",
      async () => {
        throw failure;
      },
      tools,
    )({});
    expect(result.isError).toBe(true);
    expect(result.content).toStrictEqual([
      {
        type: "text",
        text: "Tool kb_query failed: [VALIDATION_FAILED] the payload is bad",
      },
    ]);
    expect(result.structuredContent.status).toBe("error");
    expect(result.structuredContent.error).toMatchObject({
      code: "VALIDATION_FAILED",
      message: "the payload is bad",
      retryable: false,
    });
  });

  test("a coded error ends its text with the corrected call it carries", async () => {
    const { runtime: tools } = runtime();
    const failure = Object.assign(new Error("ignored"), {
      name: "OperationError",
      code: "VALIDATION_FAILED",
      detail: "the payload is bad",
      retryable: false,
      retry: {
        operation: "kb_query",
        input: { type: "req" },
        reason: "The same input with Kibi's fixes applied.",
      },
    });
    const result = await register(
      "kb_query",
      async () => {
        throw failure;
      },
      tools,
    )({});
    expect(result.content).toStrictEqual([
      {
        type: "text",
        text: 'Tool kb_query failed: [VALIDATION_FAILED] the payload is bad\nCorrected input: kb_query {"type":"req"}',
      },
    ]);
  });

  test("a coded error keeps the routing notice", async () => {
    const notice = {
      code: "workspace_mismatch",
      severity: "warning",
      message: "m",
      detail: {
        requested: "/a",
        resolved: "/c",
        answeredFrom: "/b",
        reason: "pinned",
      },
    };
    setWorkspaceRouter({
      route: async (_name: string, args: Record<string, unknown>) => ({
        kind: "local",
        args,
        notice,
      }),
    } as unknown as WorkspaceRouter);
    const { runtime: tools } = runtime();
    const result = await register(
      "kb_query",
      async () => {
        throw Object.assign(new Error("x"), {
          name: "InputError",
          code: "INVALID_INPUT",
          detail: "bad input",
          retryable: true,
        });
      },
      tools,
    )({});
    expect(
      (result.structuredContent.diagnostics as unknown[]).at(-1),
    ).toStrictEqual(notice);
  });

  test("a wedged mutation resets the engine and records the reset in usage", async () => {
    process.env[TIMEOUT_ENV] = "20";
    for (const [reset, expected] of [
      [
        async () => {},
        { reset_attempted: true, reset_succeeded: true, reset_error: null },
      ],
      [
        async () => {
          throw new Error("reset broke");
        },
        {
          reset_attempted: true,
          reset_succeeded: false,
          reset_error: "reset broke",
        },
      ],
      [
        () => Promise.reject("plain"),
        { reset_attempted: true, reset_succeeded: false, reset_error: "plain" },
      ],
    ] as const) {
      const resetProlog = mock(reset);
      const { runtime: tools, usage } = runtime({
        diagnosticModeEnabled: () => true,
        resetProlog,
      });
      const spec: RuntimeOperationSpec<Record<string, unknown>, unknown> = {
        name: "kb_delete",
        effects: ["kb-write"],
        requiresProlog: false,
        execute: () => new Promise(() => {}),
      };
      const result = await register(
        "kb_delete",
        async () => undefined,
        tools,
        spec,
      )({ ids: ["X"] });
      expect(resetProlog).toHaveBeenCalledWith("tool timeout: kb_delete");
      expect(
        (result.structuredContent.error as Record<string, unknown>).code,
      ).toBe("MUTATION_OUTCOME_UNKNOWN");
      expect(usage).toHaveLength(1);
      expect(usage[0]).toMatchObject(expected);
    }
  }, 20_000);

  test("a mutation that settles soon after the timeout is not reset", async () => {
    process.env[TIMEOUT_ENV] = "20";
    const resetProlog = mock(async () => {});
    const { runtime: tools } = runtime({ resetProlog });
    const spec: RuntimeOperationSpec<Record<string, unknown>, unknown> = {
      name: "kb_delete",
      effects: ["workspace-write"],
      requiresProlog: false,
      execute: (_input, context) =>
        new Promise((resolve) => {
          context.signal?.addEventListener("abort", () =>
            setTimeout(() => resolve({ late: true }), 30),
          );
        }),
    };
    await register("kb_delete", async () => undefined, tools, spec)({});
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(resetProlog).not.toHaveBeenCalled();
  });
});
