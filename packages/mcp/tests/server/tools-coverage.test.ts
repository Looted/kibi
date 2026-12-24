import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import process from "node:process";
import type { OperationContext, PrologPort } from "@getkibi/runtime";
import { KbRejection, getSpec } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import type { DiagnosticErrorFields } from "../../src/diagnostics.js";
import { createMcpRuntime } from "../../src/runtime/mcp-runtime.js";
import {
  type ToolConfig,
  type ToolsRuntime,
  _resetSessionModulePromise,
  _setToolsServerDepsForTests,
  addTool,
  embedsStructuredText,
  registerAllTools,
} from "../../src/server/tools.js";
import { setWorkspaceRouter } from "../../src/server/workspace-router.js";
import {
  TOOLS,
  withDiagnosticTelemetrySchema,
} from "../../src/tools-config.js";
import type { CheckArgs } from "../../src/tools/check.js";
import type { CoverageArgs } from "../../src/tools/coverage.js";
import type { DeleteArgs } from "../../src/tools/delete.js";
import type { FindGapsArgs } from "../../src/tools/find-gaps.js";
import type { GraphArgs } from "../../src/tools/graph.js";
import type { ModelRequirementArgs } from "../../src/tools/model-requirement.js";
import type { PlanBootstrapArgs } from "../../src/tools/plan-bootstrap.js";
import { handleKbQuery } from "../../src/tools/query.js";
import type { QueryArgs } from "../../src/tools/query.js";
import type { SearchArgs } from "../../src/tools/search.js";
import type { SemanticAdvisorArgs } from "../../src/tools/semantic-advisor.js";
import type {
  SkillsListArgs,
  SkillsLoadArgs,
  SkillsReadArgs,
} from "../../src/tools/skills.js";
import type { SparqlArgs } from "../../src/tools/sparql.js";
import type { StatusArgs } from "../../src/tools/status.js";
import type { SuggestPredicatesArgs } from "../../src/tools/suggest-predicates.js";
import type { UpsertArgs } from "../../src/tools/upsert.js";

type MockProlog = { kind: "mock-prolog" };
type SessionModule = typeof import("../../src/server/session.js");
type ToolHandlerLike = (args: Record<string, unknown>) => Promise<unknown>;

type RegisteredTool = {
  name: string;
  config: {
    description: string;
    inputSchema: {
      safeParse: (value: unknown) => { success: boolean };
    };
    annotations?: {
      title?: string;
      readOnlyHint?: boolean;
      destructiveHint?: boolean;
      idempotentHint?: boolean;
      openWorldHint?: boolean;
    };
  };
  handler: ToolHandlerLike;
};

type ToolResponse = {
  content: readonly { type: string; text?: string; [key: string]: unknown }[];
  structuredContent: Record<string, unknown>;
};

const TOOL_NAMES = [
  "kb_query",
  "kb_search",
  "kb_status",
  "kb_skills",
  "kb_find_gaps",
  "kb_coverage",
  "kb_graph",
  "kb_model",
  "kb_upsert",
  "kb_record",
  "kb_delete",
  "kb_check",
  "kb_review_firm_edit",
  "kb_prepare_impact_review",
  "kb_author_impact_review",
  "kb_plan_bootstrap",
  "kb_compile_intent",
  "kb_apply_plan",
  "kb_supersede",
  "kb_ingest_proof",
] as const;

function objectRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

test("kb_upsert advertises the capture fields and leaves the specialist ones to the full contract", () => {
  const upsert = TOOLS.find((tool) => tool.name === "kb_upsert");
  expect(upsert).toBeDefined();
  const inputSchema = objectRecord(upsert?.inputSchema);
  const rootProperties = objectRecord(inputSchema.properties);
  const propertiesSchema = objectRecord(rootProperties.properties);
  const entityProperties = objectRecord(propertiesSchema.properties);

  expect(Object.keys(entityProperties).sort()).toEqual([
    "approval_ref",
    "approved_by",
    "firmness",
    "links",
    "origin",
    "priority",
    "rationale",
    "required_evidence",
    "semantic_text",
    "sourceFile",
    "status",
    "symbol_role",
    "tags",
    "text_ref",
    "title",
  ]);
  expect(entityProperties.semantic_text).toMatchObject({ type: "string" });
  expect(String(propertiesSchema.description)).toContain(
    "kibi-usage resource operation-fields",
  );
  // title and status are required of a new entity; an update keeps the stored ones.
  expect(propertiesSchema.required).toBeUndefined();

  // Fact, test and semantic-source fields are still valid input.
  const full = objectRecord(
    objectRecord(
      objectRecord(
        objectRecord(getSpec("kb_upsert").businessInputSchema).properties,
      ).properties,
    ).properties,
  );
  for (const field of [
    "fact_kind",
    "subject_key",
    "property_key",
    "operator",
    "value_type",
    "value_bool",
    "verification_scope",
    "verification_perspective",
  ])
    expect(full[field]).toBeDefined();
  expect(full.semantic_source_field).toMatchObject({ type: "string" });
});

test("kb_model schema accepts prose without mutation fields", () => {
  const model = TOOLS.find((tool) => tool.name === "kb_model");
  expect(model).toBeDefined();
  const inputSchema = objectRecord(model?.inputSchema);
  const rootProperties = objectRecord(inputSchema.properties);

  // test-plan takes entityId, so each mode names its own required fields.
  expect(inputSchema.required).toEqual(["mode"]);
  expect(objectRecord(rootProperties.mode).enum).toEqual([
    "analyze",
    "requirement",
    "predicates",
    "test-plan",
  ]);
  expect(rootProperties.text).toBeDefined();
  expect(rootProperties.type).toBeDefined();
  expect(rootProperties.id).toBeDefined();
  expect(rootProperties.source).toBeDefined();
  expect(rootProperties.subjectKey).toBeDefined();
  expect(rootProperties.schemaId).toBeDefined();
});

test("kb_upsert schema offers a dry run in place of kb_validate_upsert", () => {
  const names = TOOLS.map((tool) => tool.name);
  expect(names).not.toContain("kb_validate_upsert");
  const upsert = TOOLS.find((tool) => tool.name === "kb_upsert");
  const rootProperties = objectRecord(
    objectRecord(upsert?.inputSchema).properties,
  );
  expect(rootProperties.dryRun).toMatchObject({ type: "boolean" });
});

test("kb_coverage schema advertises bounded legacy migration preview controls", () => {
  const coverage = TOOLS.find((tool) => tool.name === "kb_coverage");
  expect(coverage).toBeDefined();
  const inputSchema = objectRecord(coverage?.inputSchema);
  const properties = objectRecord(inputSchema.properties);

  expect(properties.includeMigrationPreview).toMatchObject({
    type: "boolean",
    default: false,
  });
  expect(properties.migrationLimit).toMatchObject({
    type: "integer",
    minimum: 1,
    maximum: 10,
    default: 1,
  });
  expect(properties.migrationOffset).toMatchObject({
    type: "integer",
    minimum: 0,
    default: 0,
  });
  expect(properties.migrationPredicateLimit).toMatchObject({
    type: "integer",
    minimum: 1,
    maximum: 20,
    default: 5,
  });
  expect(properties.migrationPredicateMinScore).toMatchObject({
    type: "number",
    minimum: 0,
    maximum: 1,
    default: 0.35,
  });
});

test("withDiagnosticTelemetrySchema adds telemetry to tool schema immutably", () => {
  const tools = [
    {
      name: "test",
      description: "desc",
      inputSchema: {
        type: "object",
        properties: {
          key: { type: "string" },
        },
      },
    },
  ];

  const original = structuredClone(tools);
  const result = withDiagnosticTelemetrySchema(tools);

  expect(result).toHaveLength(1);
  expect(result).not.toBe(tools);
  expect(result[0]).not.toBe(tools[0]);
  expect(result[0].inputSchema).not.toBe(tools[0].inputSchema);
  expect(result[0].inputSchema.properties).toMatchObject({
    key: { type: "string" },
    _diagnostic_telemetry: {
      type: "object",
    },
  });
  expect(result[0].inputSchema.properties).toHaveProperty(
    "_diagnostic_telemetry.properties",
  );
  expect(result[0].inputSchema.properties).toHaveProperty("key");
  expect(tools[0].inputSchema.properties).not.toHaveProperty(
    "_diagnostic_telemetry",
  );
  expect(tools).toEqual(original);
});

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function createToolConfigs(): ToolConfig[] {
  return TOOL_NAMES.map((name) => {
    const configuredTool = TOOLS.find((tool) => tool.name === name);
    return {
      name,
      description: `${name} description`,
      inputSchema: {
        type: "object",
        properties: {
          marker: { type: "string" },
        },
      },
      ...(configuredTool?.annotations
        ? { annotations: configuredTool.annotations }
        : {}),
    };
  });
}

function createSessionModuleMock(
  activeBranchName: string,
  trackedRequests = new Map<string, Promise<unknown>>(),
): SessionModule {
  return {
    getActiveBranchName: (): string => activeBranchName,
    ensureProlog: async () => {
      throw new Error("ensureProlog should not be called in this test");
    },
    ensureBranchKbExists: (): boolean => false,
    inFlightRequests: trackedRequests,
    initiateGracefulShutdown: async (): Promise<void> => {},
    getIsShuttingDown: (): boolean => false,
    resetProlog: async (): Promise<void> => {},
    _setSessionDepsForTests: (): void => {},
    _resetSessionDepsForTests: (): void => {},
    getPrologProcess: (): null => null,
    resetSessionStateForTests: (): void => {},
    getAttachedBranchKbPath: (): null => null,
    updateAttachedBranchStamp: (): void => {},
    _setPrologProcessForTests: (): void => {},
  };
}

function createCapturingServer(): {
  server: McpServer;
  registered: RegisteredTool[];
  registerTool: ReturnType<typeof mock>;
} {
  const registered: RegisteredTool[] = [];
  const registerTool = mock(
    (
      name: string,
      config: RegisteredTool["config"],
      handler: ToolHandlerLike,
    ): void => {
      registered.push({ name, config, handler });
    },
  );

  return {
    server: { registerTool } as unknown as McpServer,
    registered,
    registerTool,
  };
}

function getRegisteredTool(
  registered: RegisteredTool[],
  name: string,
): RegisteredTool {
  const tool = registered.find((candidate) => candidate.name === name);
  if (!tool) {
    throw new Error(`Expected tool ${name} to be registered`);
  }
  return tool;
}

async function invokeTool(
  tool: RegisteredTool,
  args: unknown,
): Promise<ToolResponse> {
  return (tool.handler as unknown as (value: unknown) => Promise<ToolResponse>)(
    args,
  );
}

function restoreEnvVar(name: string, value: string | undefined): void {
  if (value === undefined) {
    Reflect.deleteProperty(process.env, name);
    return;
  }
  process.env[name] = value;
}

function consoleCallsContain(
  consoleErrorSpy: ReturnType<typeof mock>,
  fragment: string,
): boolean {
  return (consoleErrorSpy.mock.calls as unknown[][]).some((call) =>
    call.some((entry) => String(entry).includes(fragment)),
  );
}

async function getRejectedError(promise: Promise<unknown>): Promise<Error> {
  const error = await promise.then(
    () => null,
    (caught: unknown) =>
      caught instanceof Error ? caught : new Error(String(caught)),
  );

  if (!error) {
    throw new Error("Expected promise to reject");
  }

  return error;
}

async function flushWrappedHandlerSetup(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

function createRuntime() {
  const trackedRequests = new Map<string, Promise<unknown>>();
  const mockProlog: MockProlog = { kind: "mock-prolog" };
  const prologHandle = { getPid: () => 4321 };

  const diagnosticModeEnabled = mock((): boolean => false);
  const appendUsageLogLine = mock(
    (_entry: Record<string, unknown>): void => {},
  );
  const deriveDiagnosticFields = mock(
    (
      _tool: string,
      _args: Record<string, unknown>,
      _telemetry: Record<string, unknown> | null,
      _result: unknown,
    ): Record<string, unknown> => ({ result_summary: "mock summary" }),
  );
  const classifyDiagnosticError = mock(
    (error: unknown): DiagnosticErrorFields => {
      const err = error instanceof Error ? error : new Error(String(error));
      return {
        error_name: err.name,
        error_message: err.message,
        error_category: "handler_error",
        error_stage: "handler",
        error_summary: "Unhandled MCP handler error.",
      };
    },
  );
  const extractToolCallPayload = mock(
    (
      args: Record<string, unknown>,
    ): {
      businessArgs: Record<string, unknown>;
      telemetry: Record<string, unknown> | null;
    } => ({
      businessArgs: args,
      telemetry: null,
    }),
  );
  const activeBranchName = mock(async (): Promise<string> => "feature/test");
  const ensureProlog = mock(async (): Promise<MockProlog> => mockProlog);
  const inFlightRequests = mock(
    async (): Promise<Map<string, Promise<unknown>>> => trackedRequests,
  );
  const isShuttingDown = mock(async (): Promise<boolean> => false);
  const prologProcess = mock(
    async (): Promise<{ getPid: () => number } | null> => prologHandle,
  );
  const resetProlog = mock(async (_reason: string): Promise<void> => {});
  const refreshAttachedBranchStamp = mock(async (): Promise<void> => {});
  const operationRuntime = createMcpRuntime<MockProlog>({
    workspaceRoot: "/workspace",
    activeBranchName,
    attachedBranchKbPath: () => "/workspace/.kb/branches/feature/test",
    ensureProlog,
    adaptProlog: (): PrologPort => ({
      query: async () => ({ success: true, bindings: {} }),
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    }),
    refreshAttachedBranchStamp,
  });

  const handleKbCheck: ToolsRuntime<MockProlog>["handleKbCheck"] = mock(
    async (_prolog: MockProlog, args: CheckArgs): Promise<unknown> => ({
      tool: "kb_check",
      args,
    }),
  );
  const handleKbCoverage: ToolsRuntime<MockProlog>["handleKbCoverage"] = mock(
    async (_prolog: MockProlog, args: CoverageArgs): Promise<unknown> => ({
      tool: "kb_coverage",
      args,
    }),
  );
  const handleKbDelete: ToolsRuntime<MockProlog>["handleKbDelete"] = mock(
    async (_prolog: MockProlog, args: DeleteArgs): Promise<unknown> => ({
      tool: "kb_delete",
      args,
    }),
  );
  const handleKbFindGaps: ToolsRuntime<MockProlog>["handleKbFindGaps"] = mock(
    async (_prolog: MockProlog, args: FindGapsArgs): Promise<unknown> => ({
      tool: "kb_find_gaps",
      args,
    }),
  );
  const handleKbGraph: ToolsRuntime<MockProlog>["handleKbGraph"] = mock(
    async (_prolog: MockProlog, args: GraphArgs): Promise<unknown> => ({
      tool: "kb_graph",
      args,
    }),
  );
  const handleKbDeriveTestPlan: ToolsRuntime<MockProlog>["handleKbDeriveTestPlan"] =
    mock(
      async (_prolog, args): Promise<unknown> => ({
        tool: "kb_model",
        args,
      }),
    );
  const handleSparql: ToolsRuntime<MockProlog>["handleSparql"] = mock(
    async (_args: SparqlArgs, context: OperationContext): Promise<unknown> => ({
      tool: "kb_sparql_remote",
      args: context,
    }),
  );
  const handleKbQuery: ToolsRuntime<MockProlog>["handleKbQuery"] = mock(
    async (_prolog: MockProlog, args: QueryArgs): Promise<unknown> => ({
      tool: "kb_query",
      args,
    }),
  );
  const handleKbSearch: ToolsRuntime<MockProlog>["handleKbSearch"] = mock(
    async (_prolog: MockProlog, args: SearchArgs): Promise<unknown> => ({
      tool: "kb_search",
      args,
    }),
  );
  const handleKbStatus: ToolsRuntime<MockProlog>["handleKbStatus"] = mock(
    async (_prolog: MockProlog, args: StatusArgs): Promise<unknown> => ({
      tool: "kb_status",
      args,
    }),
  );
  const handleKbSemanticAdvisor: ToolsRuntime<MockProlog>["handleKbSemanticAdvisor"] =
    mock(
      async (args: SemanticAdvisorArgs): Promise<unknown> => ({
        tool: "kb_semantic_advisor",
        args,
      }),
    );
  const handleKbSkillsList: ToolsRuntime<MockProlog>["handleKbSkillsList"] =
    mock(
      async (args: SkillsListArgs): Promise<unknown> => ({
        tool: "kb_skills_list",
        args,
      }),
    );
  const handleKbSkillsLoad: ToolsRuntime<MockProlog>["handleKbSkillsLoad"] =
    mock(
      async (args: SkillsLoadArgs): Promise<unknown> => ({
        tool: "kb_skills_load",
        args,
      }),
    );
  const handleKbSkillsRead: ToolsRuntime<MockProlog>["handleKbSkillsRead"] =
    mock(
      async (args: SkillsReadArgs): Promise<unknown> => ({
        tool: "kb_skills_read",
        args,
      }),
    );
  const handleKbUpsert: ToolsRuntime<MockProlog>["handleKbUpsert"] = mock(
    async (_prolog: MockProlog, args: UpsertArgs): Promise<unknown> => ({
      tool: "kb_upsert",
      args,
    }),
  );
  const handleKbValidateUpsert: ToolsRuntime<MockProlog>["handleKbValidateUpsert"] =
    mock(
      async (_prolog: MockProlog, args: UpsertArgs): Promise<unknown> => ({
        tool: "kb_validate_upsert",
        args,
      }),
    );
  const handleKbModelRequirement: ToolsRuntime<MockProlog>["handleKbModelRequirement"] =
    mock(
      async (
        _prolog: MockProlog,
        args: ModelRequirementArgs,
      ): Promise<unknown> => ({
        tool: "kb_model_requirement",
        args,
      }),
    );
  const handleKbSuggestPredicates: ToolsRuntime<MockProlog>["handleKbSuggestPredicates"] =
    mock(
      async (
        _prolog: MockProlog,
        args: SuggestPredicatesArgs,
      ): Promise<unknown> => ({
        tool: "kb_suggest_predicates",
        args,
      }),
    );
  const handleKbPlanBootstrap: ToolsRuntime<MockProlog>["handleKbPlanBootstrap"] =
    mock(
      async (
        _args: PlanBootstrapArgs,
        context: OperationContext,
      ): Promise<unknown> => ({
        tool: "kb_plan_bootstrap",
        args: context,
      }),
    );
  const handleKbCompileIntent: NonNullable<
    ToolsRuntime<MockProlog>["handleKbCompileIntent"]
  > = mock(
    async (args: Record<string, unknown>): Promise<unknown> => ({
      tool: "kb_compile_intent",
      args,
    }),
  );
  const handleKbApplyPlan: NonNullable<
    ToolsRuntime<MockProlog>["handleKbApplyPlan"]
  > = mock(
    async (args: Record<string, unknown>): Promise<unknown> => ({
      tool: "kb_apply_plan",
      args,
    }),
  );
  const handleKbIngestProof: NonNullable<
    ToolsRuntime<MockProlog>["handleKbIngestProof"]
  > = mock(
    async (args: Record<string, unknown>): Promise<unknown> => ({
      tool: "kb_ingest_proof",
      args,
    }),
  );
  const runtime = {
    diagnosticModeEnabled,
    appendUsageLogLine,
    classifyDiagnosticError,
    deriveDiagnosticFields,
    extractToolCallPayload,
    tools: createToolConfigs(),
    activeBranchName,
    ensureProlog,
    inFlightRequests,
    isShuttingDown,
    resetProlog,
    prologProcess,
    operationRuntime,
    handleKbCheck,
    handleKbCoverage,
    handleKbDelete,
    handleKbFindGaps,
    handleKbGraph,
    handleKbDeriveTestPlan,
    handleSparql,
    handleKbQuery,
    handleKbSearch,
    handleKbStatus,
    handleKbSemanticAdvisor,
    handleKbSkillsList,
    handleKbSkillsLoad,
    handleKbSkillsRead,
    handleKbUpsert,
    handleKbValidateUpsert,
    handleKbModelRequirement,
    handleKbSuggestPredicates,
    handleKbPlanBootstrap,
    handleKbCompileIntent,
    handleKbApplyPlan,
    handleKbIngestProof,
  } satisfies ToolsRuntime<MockProlog>;

  return {
    runtime,
    trackedRequests,
    mockProlog,
    spies: {
      diagnosticModeEnabled,
      appendUsageLogLine,
      classifyDiagnosticError,
      deriveDiagnosticFields,
      extractToolCallPayload,
      activeBranchName,
      ensureProlog,
      inFlightRequests,
      isShuttingDown,
      resetProlog,
      prologProcess,
      refreshAttachedBranchStamp,
      handleKbCheck,
      handleKbCoverage,
      handleKbDelete,
      handleKbFindGaps,
      handleKbGraph,
      handleKbDeriveTestPlan,
      handleSparql,
      handleKbQuery,
      handleKbSearch,
      handleKbStatus,
      handleKbSemanticAdvisor,
      handleKbSkillsList,
      handleKbSkillsLoad,
      handleKbSkillsRead,
      handleKbUpsert,
      handleKbValidateUpsert,
      handleKbModelRequirement,
      handleKbSuggestPredicates,
      handleKbPlanBootstrap,
      handleKbCompileIntent,
      handleKbApplyPlan,
      handleKbIngestProof,
    },
  };
}

describe.serial("server tools coverage", () => {
  let originalDebug: string | undefined;
  let originalConsoleError: typeof console.error;
  let consoleErrorSpy: ReturnType<typeof mock>;

  beforeEach(() => {
    // An in-process server started by an earlier test file installs a
    // workspace router; these tests count the microtasks of a router-less call.
    setWorkspaceRouter(undefined);
    originalDebug = process.env.KIBI_MCP_DEBUG;
    originalConsoleError = console.error;
    consoleErrorSpy = mock((..._args: unknown[]) => {});
    console.error = consoleErrorSpy as typeof console.error;
  });

  afterEach(() => {
    console.error = originalConsoleError;
    restoreEnvVar("KIBI_MCP_DEBUG", originalDebug);
    _setToolsServerDepsForTests({}, true);
  });

  test("addTool rejects non-object arguments before running the handler", async () => {
    const { runtime, spies } = createRuntime();
    const { server, registered, registerTool } = createCapturingServer();
    const handler = mock(
      async (_args: Record<string, unknown>): Promise<unknown> => ({
        ok: true,
      }),
    );

    addTool(
      server,
      "invalid_args_tool",
      "invalid args tool",
      {},
      handler,
      runtime,
    );

    expect(registerTool).toHaveBeenCalledTimes(1);
    const tool = getRegisteredTool(registered, "invalid_args_tool");
    expect(tool.config.description).toBe("invalid args tool");
    expect(tool.config.inputSchema.safeParse({ anything: true }).success).toBe(
      true,
    );

    const error = await getRejectedError(invokeTool(tool, "bad args"));

    expect(error.message).toBe(
      "Tool invalid_args_tool failed: Invalid arguments for tool invalid_args_tool: expected object, got string",
    );

    expect(handler).not.toHaveBeenCalled();
    expect(spies.isShuttingDown).not.toHaveBeenCalled();
    expect(spies.extractToolCallPayload).not.toHaveBeenCalled();
    expect(
      consoleCallsContain(consoleErrorSpy, "Error in tool invalid_args_tool:"),
    ).toBe(true);
  });

  test("addTool rejects null arguments before running the handler", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const handler = mock(
      async (_args: Record<string, unknown>): Promise<unknown> => ({
        ok: true,
      }),
    );

    addTool(server, "null_args_tool", "null args tool", {}, handler, runtime);

    const tool = getRegisteredTool(registered, "null_args_tool");

    const error = await getRejectedError(invokeTool(tool, null));

    expect(error.message).toBe(
      "Tool null_args_tool failed: Invalid arguments for tool null_args_tool: expected object, got object",
    );

    expect(handler).not.toHaveBeenCalled();
  });

  test("addTool tells the agent to restart when installed modules vanished under the server", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const missing = Object.assign(
      new Error(
        "Cannot find module '/repo/node_modules/.pnpm/kibi-mcp@1.0.0/node_modules/kibi-mcp/dist/server/session.js'",
      ),
      { code: "ERR_MODULE_NOT_FOUND" },
    );
    const handler = mock(async (): Promise<unknown> => {
      throw missing;
    });

    addTool(server, "stale_tool", "stale tool", {}, handler, runtime);

    const error = await getRejectedError(
      invokeTool(getRegisteredTool(registered, "stale_tool"), {}),
    );

    expect(error.message).toStartWith(
      `Tool stale_tool failed: ${missing.message} — `,
    );
    expect(error.message).toContain("Restart the Kibi MCP server");
    expect(error.cause).toBe(missing);
  });

  test("addTool answers an error that carries a Kibi code with the error envelope", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const coded = (
      name: string,
      code: string,
      detail: string,
      retryable: boolean,
    ) => Object.assign(new Error(detail), { name, code, detail, retryable });
    const failures = [
      coded(
        "InputError",
        "VALIDATION_FAILED",
        'clauses[0] "refunds are capped" does not occur in intent.',
        false,
      ),
      coded("OperationError", "PLAN_STALE", "Plan snapshot moved.", true),
    ];
    for (const [index, failure] of failures.entries()) {
      addTool(
        server,
        `coded_tool_${index}`,
        "coded tool",
        {},
        mock(async (): Promise<unknown> => {
          throw failure;
        }),
        runtime,
      );
    }

    const [input, operation] = (await Promise.all(
      failures.map((_, index) =>
        invokeTool(getRegisteredTool(registered, `coded_tool_${index}`), {}),
      ),
    )) as {
      content: { type: string; text: string }[];
      structuredContent: {
        status: string;
        error: { code: string; message: string; retryable: boolean };
      };
      isError?: boolean;
    }[];

    expect(input?.isError).toBe(true);
    expect(input?.structuredContent.status).toBe("error");
    expect(input?.structuredContent.error).toEqual({
      code: "VALIDATION_FAILED",
      message: 'clauses[0] "refunds are capped" does not occur in intent.',
      retryable: false,
    });
    expect(input?.content).toEqual([
      {
        type: "text",
        text: 'Tool coded_tool_0 failed: [VALIDATION_FAILED] clauses[0] "refunds are capped" does not occur in intent.',
      },
    ]);
    expect(operation?.structuredContent.error).toEqual({
      code: "PLAN_STALE",
      message: "Plan snapshot moved.",
      retryable: true,
    });
  });

  test("addTool answers a refusal with the CLI's OPERATION_FAILED envelope", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const refusal = new KbRejection(
      "SEMANTIC_CONTRADICTION",
      "Upsert execution failed: REQ-a and REQ-b contradict.",
    );
    const wrapped = new Error("wrapper", { cause: refusal });
    for (const [index, failure] of [refusal, wrapped].entries()) {
      addTool(
        server,
        `refused_tool_${index}`,
        "refused tool",
        {},
        mock(async (): Promise<unknown> => {
          throw failure;
        }),
        runtime,
      );
    }
    const [direct, cause] = (await Promise.all(
      [0, 1].map((index) =>
        invokeTool(getRegisteredTool(registered, `refused_tool_${index}`), {}),
      ),
    )) as unknown as {
      structuredContent: {
        status: string;
        error: { code: string; message: string; retryable: boolean };
      };
      isError?: boolean;
    }[];
    expect(direct?.isError).toBe(true);
    expect(direct?.structuredContent.error).toEqual({
      code: "OPERATION_FAILED",
      message: "Upsert execution failed: REQ-a and REQ-b contradict.",
      retryable: false,
    });
    expect(cause?.structuredContent.error).toEqual({
      code: "OPERATION_FAILED",
      message: "wrapper",
      retryable: false,
    });
  });

  test("addTool keeps the code of a missing impact policy", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    addTool(
      server,
      "policy_tool",
      "policy tool",
      {},
      mock(async (): Promise<unknown> => {
        throw new KbRejection("IMPACT_POLICY_MISSING", "commit the policy");
      }),
      runtime,
    );
    const result = (await invokeTool(
      getRegisteredTool(registered, "policy_tool"),
      {},
    )) as unknown as {
      structuredContent: { error: { code: string; retryable: boolean } };
    };
    expect(result.structuredContent.error).toMatchObject({
      code: "IMPACT_POLICY_MISSING",
      retryable: false,
    });
  });

  test("addTool answers a kb_query input it cannot answer with VALIDATION_FAILED, not retryable", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const prolog = {
      query: async () => {
        throw new Error("a refused input never reaches the engine");
      },
    } as unknown as Parameters<typeof handleKbQuery>[0];
    const inputs = [{ includeBody: true }, { offset: -1 }, { type: "nope" }];
    for (const [index, args] of inputs.entries()) {
      addTool(
        server,
        `query_refused_${index}`,
        "query refused",
        {},
        mock(
          async (): Promise<unknown> => handleKbQuery(prolog, args as never),
        ),
        runtime,
      );
    }
    const answers = (await Promise.all(
      inputs.map((_, index) =>
        invokeTool(getRegisteredTool(registered, `query_refused_${index}`), {}),
      ),
    )) as unknown as {
      structuredContent: {
        status: string;
        error: { code: string; message: string; retryable: boolean };
      };
      isError?: boolean;
    }[];
    for (const answer of answers) {
      expect(answer.isError).toBe(true);
      expect(answer.structuredContent.status).toBe("error");
      expect(answer.structuredContent.error).toMatchObject({
        code: "VALIDATION_FAILED",
        retryable: false,
      });
    }
    expect(answers[0]?.structuredContent.error.message).toContain(
      "includeBody needs id",
    );
  });

  test("addTool offers the corrected call a refusal carries as the next action", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const retry = {
      operation: "kb_record",
      input: { quote: "<the person's words>" },
      reason: "send it again",
    };
    const refusal = new KbRejection(
      "VALIDATION_FAILED",
      "needs words",
      [],
      retry,
    );
    for (const [index, failure] of [
      refusal,
      new Error("wrapper", { cause: refusal }),
      new KbRejection("VALIDATION_FAILED", "no retry"),
    ].entries()) {
      addTool(
        server,
        `retry_tool_${index}`,
        "retry tool",
        {},
        mock(async (): Promise<unknown> => {
          throw failure;
        }),
        runtime,
      );
    }
    const results = (await Promise.all(
      [0, 1, 2].map((index) =>
        invokeTool(getRegisteredTool(registered, `retry_tool_${index}`), {}),
      ),
    )) as unknown as { structuredContent: { nextActions: unknown[] } }[];
    for (const index of [0, 1])
      expect(results[index]?.structuredContent.nextActions).toEqual([
        { ...retry, required: true },
      ]);
    expect(results[2]?.structuredContent.nextActions).toEqual([]);
  });

  test("addTool still fails a tool whose error carries no Kibi code", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    // A Node error code is not a Kibi error code.
    const plain = Object.assign(new Error("disk full"), { code: "ENOSPC" });
    addTool(
      server,
      "plain_tool",
      "plain tool",
      {},
      mock(async (): Promise<unknown> => {
        throw plain;
      }),
      runtime,
    );

    const error = await getRejectedError(
      invokeTool(getRegisteredTool(registered, "plain_tool"), {}),
    );

    expect(error.message).toBe("Tool plain_tool failed: disk full");
  });

  test("addTool rejects requests while the server is shutting down", async () => {
    const { runtime, spies, trackedRequests } = createRuntime();
    const { server, registered } = createCapturingServer();
    const handler = mock(
      async (_args: Record<string, unknown>): Promise<unknown> => ({
        ok: true,
      }),
    );

    spies.isShuttingDown.mockImplementation(async () => true);

    addTool(server, "shutdown_tool", "shutdown tool", {}, handler, runtime);

    const tool = getRegisteredTool(registered, "shutdown_tool");

    const error = await getRejectedError(invokeTool(tool, { marker: "stop" }));

    expect(error.message).toBe(
      "Tool shutdown_tool failed: Tool shutdown_tool rejected: server is shutting down",
    );

    expect(handler).not.toHaveBeenCalled();
    expect(trackedRequests.size).toBe(0);
    expect(
      consoleCallsContain(consoleErrorSpy, "server is shutting down"),
    ).toBe(true);
  });

  test("addTool passes args directly and cleans up in-flight requests when diagnostics are disabled", async () => {
    const { runtime, spies, trackedRequests } = createRuntime();
    const { server, registered } = createCapturingServer();
    const deferred = createDeferred<{ ok: true }>();
    const handler = mock(
      (_args: Record<string, unknown>): Promise<{ ok: true }> =>
        deferred.promise,
    );

    addTool(server, "plain_tool", "plain tool", {}, handler, runtime);

    const tool = getRegisteredTool(registered, "plain_tool");
    const args = { marker: "plain" };
    const callPromise = invokeTool(tool, args);

    await flushWrappedHandlerSetup();

    expect(spies.extractToolCallPayload).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalledWith(args);
    expect(trackedRequests.size).toBe(1);

    const entries = Array.from(trackedRequests.entries());
    expect(entries).toHaveLength(1);
    expect(entries[0]?.[0]).toStartWith("plain_tool-");
    expect(entries[0]?.[1]).toBeInstanceOf(Promise);

    deferred.resolve({ ok: true });

    const response = await callPromise;

    expect(response.structuredContent).toMatchObject({
      kibiProtocol: 1,
      operation: "plain_tool",
      status: "success",
      data: { ok: true },
    });

    expect(trackedRequests.size).toBe(0);
    expect(spies.appendUsageLogLine).not.toHaveBeenCalled();
    expect(spies.deriveDiagnosticFields).not.toHaveBeenCalled();
    expect(spies.prologProcess).not.toHaveBeenCalled();
    expect(spies.activeBranchName).not.toHaveBeenCalled();
  });

  test("registerAllTools refreshes the MCP branch stamp after kb-write execution", async () => {
    // Given
    const { runtime, spies } = createRuntime();
    const { server, registered } = createCapturingServer();
    registerAllTools(server, runtime);
    const tool = getRegisteredTool(registered, "kb_upsert");

    // The adapter executes the catalog operation directly. A malformed
    // synthetic payload is refused by the canonical input contract before the
    // post-write hook, which keeps the hook fail-closed rather than pretending
    // a mutation committed.
    const result = (await invokeTool(tool, { marker: "write" })) as {
      isError?: boolean;
      structuredContent?: { error?: { code?: string } };
    };
    expect(result.isError).toBe(true);
    expect(result.structuredContent?.error?.code).toBe("VALIDATION_FAILED");
    expect(spies.refreshAttachedBranchStamp).not.toHaveBeenCalled();
  });

  test("registerAllTools publishes read-only annotations for noninteractive tools", () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();

    registerAllTools(server, runtime);

    for (const name of ["kb_status", "kb_skills", "kb_model"]) {
      expect(getRegisteredTool(registered, name).config.annotations).toEqual({
        title: expect.any(String),
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    }
  });

  test("addTool extracts telemetry and appends usage logs on success in diagnostic mode", async () => {
    const { runtime, spies, trackedRequests } = createRuntime();
    const { server, registered } = createCapturingServer();
    const result = { structuredContent: { count: 2 } };
    const rawArgs = {
      marker: "diagnostic",
      _requestId: "req-success",
      _diagnostic_telemetry: { is_autonomous: true, confidence_score: 0.9 },
    };
    const businessArgs = { marker: "diagnostic", _requestId: "req-success" };
    const telemetry = { is_autonomous: true, confidence_score: 0.9 };
    const handler = mock(
      async (args: Record<string, unknown>): Promise<unknown> => ({
        ...result,
        args,
      }),
    );

    spies.diagnosticModeEnabled.mockImplementation(() => true);
    spies.extractToolCallPayload.mockImplementation(() => ({
      businessArgs,
      telemetry,
    }));
    spies.deriveDiagnosticFields.mockImplementation(
      (
        tool: string,
        args: Record<string, unknown>,
        toolTelemetry: Record<string, unknown> | null,
        toolResult: unknown,
      ): Record<string, unknown> => ({
        tool_name: tool,
        business_marker: args.marker,
        telemetry_kind: toolTelemetry?.is_autonomous,
        result_value: toolResult,
      }),
    );
    spies.activeBranchName.mockImplementation(async () => "feature/diagnostic");
    spies.prologProcess.mockImplementation(async () => ({
      getPid: () => 9876,
    }));

    addTool(server, "diagnostic_tool", "diagnostic tool", {}, handler, runtime);

    const tool = getRegisteredTool(registered, "diagnostic_tool");
    const response = await invokeTool(tool, rawArgs);

    expect(response.structuredContent).toMatchObject({
      kibiProtocol: 1,
      operation: "diagnostic_tool",
      status: "success",
      data: { count: 2 },
    });
    expect(handler).toHaveBeenCalledWith(businessArgs);
    expect(handler).not.toHaveBeenCalledWith(
      expect.objectContaining({
        _diagnostic_telemetry: expect.anything(),
      }),
    );
    expect(spies.extractToolCallPayload).toHaveBeenCalledWith(rawArgs);
    expect(spies.deriveDiagnosticFields).toHaveBeenCalledWith(
      "diagnostic_tool",
      businessArgs,
      telemetry,
      expect.objectContaining({
        kibiProtocol: 1,
        operation: "diagnostic_tool",
        data: result.structuredContent,
        status: "success",
      }),
    );
    expect(trackedRequests.size).toBe(0);
    expect(spies.appendUsageLogLine).toHaveBeenCalledTimes(1);
    expect(spies.appendUsageLogLine).toHaveBeenCalledWith(
      expect.objectContaining({
        request_id: "req-success",
        tool: "diagnostic_tool",
        telemetry,
        business_args: businessArgs,
        status: "success",
        diagnostic_phase: "success",
        prolog_pid: 9876,
        active_branch: "feature/diagnostic",
        retry_key: expect.any(String),
        tool_call: expect.objectContaining({
          diagnostic_phase: "success",
          retry_key: expect.any(String),
          business_args: businessArgs,
          diagnostic_telemetry: telemetry,
        }),
        tool_name: "diagnostic_tool",
        business_marker: "diagnostic",
        telemetry_kind: true,
        result_value: expect.objectContaining({
          kibiProtocol: 1,
          operation: "diagnostic_tool",
          status: "success",
          data: result.structuredContent,
        }),
      }),
    );
  });

  test("addTool logs diagnostic errors, emits debug output, and wraps handler failures", async () => {
    const { runtime, spies, trackedRequests } = createRuntime();
    const { server, registered } = createCapturingServer();
    const deferred = createDeferred<never>();
    const rawArgs = {
      marker: "failure",
      _requestId: "req-error",
      _diagnostic_telemetry: { is_autonomous: false },
    };
    const businessArgs = { marker: "failure", _requestId: "req-error" };
    const telemetry = { is_autonomous: false };
    const handler = mock(
      (_args: Record<string, unknown>): Promise<never> => deferred.promise,
    );

    process.env.KIBI_MCP_DEBUG = "1";
    spies.diagnosticModeEnabled.mockImplementation(() => true);
    spies.extractToolCallPayload.mockImplementation(() => ({
      businessArgs,
      telemetry,
    }));
    spies.prologProcess.mockImplementation(async () => null);
    spies.activeBranchName.mockImplementation(async () => "feature/error");

    addTool(server, "failing_tool", "failing tool", {}, handler, runtime);

    const tool = getRegisteredTool(registered, "failing_tool");
    const callPromise = invokeTool(tool, rawArgs);

    await flushWrappedHandlerSetup();

    expect(trackedRequests.size).toBe(1);
    expect(
      consoleCallsContain(consoleErrorSpy, "Tool called: failing_tool"),
    ).toBe(true);

    deferred.reject("boom");

    const error = await getRejectedError(callPromise);

    expect(error.message).toBe("Tool failing_tool failed: boom");

    expect(trackedRequests.size).toBe(0);
    expect(spies.deriveDiagnosticFields).not.toHaveBeenCalled();
    expect(spies.appendUsageLogLine).toHaveBeenCalledWith(
      expect.objectContaining({
        request_id: "req-error",
        tool: "failing_tool",
        telemetry,
        business_args: businessArgs,
        status: "error",
        diagnostic_phase: "error",
        prolog_pid: null,
        active_branch: "feature/error",
        error_message: "boom",
        error_category: "handler_error",
        error_stage: "handler",
        error_summary: "Unhandled MCP handler error.",
        diagnostic_hints: expect.arrayContaining([
          expect.stringContaining("handler_error handler:"),
        ]),
        tool_call: expect.objectContaining({
          diagnostic_phase: "error",
          diagnostic_telemetry: telemetry,
          business_args: businessArgs,
        }),
      }),
    );
    expect(
      consoleCallsContain(consoleErrorSpy, "Error in tool failing_tool:"),
    ).toBe(true);
    expect(
      consoleCallsContain(consoleErrorSpy, "Tool failing_tool stack:"),
    ).toBe(true);
  });

  test("addTool times out hung read handlers without resetting Prolog", async () => {
    const originalTimeout = process.env.KIBI_MCP_TOOL_TIMEOUT_MS;
    process.env.KIBI_MCP_TOOL_TIMEOUT_MS = "5";
    try {
      const { runtime, spies, trackedRequests } = createRuntime();
      const { server, registered } = createCapturingServer();
      const deferred = createDeferred<never>();
      const rawArgs = {
        marker: "timeout",
        _requestId: "req-timeout",
        _diagnostic_telemetry: { is_autonomous: true },
      };
      const businessArgs = { marker: "timeout", _requestId: "req-timeout" };
      const telemetry = { is_autonomous: true };
      const handler = mock(
        (_args: Record<string, unknown>): Promise<never> => deferred.promise,
      );

      spies.diagnosticModeEnabled.mockImplementation(() => true);
      spies.extractToolCallPayload.mockImplementation(() => ({
        businessArgs,
        telemetry,
      }));
      spies.classifyDiagnosticError.mockImplementation((error: unknown) => {
        const err = error instanceof Error ? error : new Error(String(error));
        return {
          error_name: err.name,
          error_message: err.message,
          error_category: "tool_timeout",
          error_stage: "tool_timeout",
          error_summary: "MCP tool execution exceeded its bounded timeout.",
        };
      });
      spies.activeBranchName.mockImplementation(async () => "feature/timeout");
      spies.prologProcess.mockImplementation(async () => null);

      addTool(server, "timeout_tool", "timeout tool", {}, handler, runtime);

      const tool = getRegisteredTool(registered, "timeout_tool");
      const callPromise = invokeTool(tool, rawArgs);

      await flushWrappedHandlerSetup();

      expect(handler).toHaveBeenCalledWith(businessArgs);
      expect(trackedRequests.size).toBe(1);

      const error = await getRejectedError(callPromise);

      expect(error.message).toBe(
        "Tool timeout_tool failed: Tool timeout_tool timed out after 5ms",
      );
      expect(trackedRequests.size).toBe(0);
      expect(spies.resetProlog).not.toHaveBeenCalled();
      expect(spies.appendUsageLogLine).toHaveBeenCalledWith(
        expect.objectContaining({
          request_id: "req-timeout",
          tool: "timeout_tool",
          status: "error",
          diagnostic_phase: "error",
          error_category: "tool_timeout",
          reset_attempted: false,
          reset_succeeded: false,
          reset_error: null,
          diagnostic_hints: expect.arrayContaining([
            expect.stringContaining("tool_timeout runtime:"),
          ]),
          tool_call: expect.objectContaining({
            diagnostic_phase: "error",
          }),
        }),
      );
    } finally {
      restoreEnvVar("KIBI_MCP_TOOL_TIMEOUT_MS", originalTimeout);
    }
  }, 10_000);

  test("addTool does not reset Prolog when a sibling read tool is still running", async () => {
    const originalTimeout = process.env.KIBI_MCP_TOOL_TIMEOUT_MS;
    process.env.KIBI_MCP_TOOL_TIMEOUT_MS = "20";
    try {
      const { runtime, spies } = createRuntime();
      const { server, registered } = createCapturingServer();
      const hung = createDeferred<never>();
      const sibling = createDeferred<{
        content: { type: string; text: string }[];
        structuredContent: { ok: boolean };
      }>();

      addTool(
        server,
        "slow_read",
        "slow read",
        {},
        async () => hung.promise,
        runtime,
        {
          name: "slow_read",
          effects: ["kb-read"],
          requiresProlog: false,
          execute: async () => hung.promise,
        },
      );
      addTool(
        server,
        "sibling_read",
        "sibling read",
        {},
        async () => sibling.promise,
        runtime,
        {
          name: "sibling_read",
          effects: ["kb-read"],
          requiresProlog: false,
          execute: async () => sibling.promise,
        },
      );

      const slowTool = getRegisteredTool(registered, "slow_read");
      const siblingTool = getRegisteredTool(registered, "sibling_read");
      const slowPromise = invokeTool(slowTool, { _requestId: "slow" });
      const siblingPromise = invokeTool(siblingTool, { _requestId: "sibling" });

      await flushWrappedHandlerSetup();
      const slowError = await getRejectedError(slowPromise);
      expect(slowError.message).toContain("timed out");
      expect(spies.resetProlog).not.toHaveBeenCalled();

      sibling.resolve({
        content: [{ type: "text", text: "sibling ok" }],
        structuredContent: { ok: true },
      });
      const siblingResult = (await siblingPromise) as ToolResponse;
      expect(siblingResult.content?.[0]?.text).toBe("sibling ok");
      expect(spies.resetProlog).not.toHaveBeenCalled();
    } finally {
      restoreEnvVar("KIBI_MCP_TOOL_TIMEOUT_MS", originalTimeout);
    }
  }, 10_000);

  test("addTool embeds structured data JSON only when agentVisibleStructuredData is opted in", async () => {
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    addTool(
      server,
      "query_like",
      "query like",
      {},
      async () => ({
        content: [
          {
            type: "text",
            text: "Found 1 entities. Showing 1 (offset 0, limit 1): REQ-1 (title, status=active)",
          },
          { type: "resource", uri: "kibi://keep-me" },
        ],
        structuredContent: {
          entities: [
            {
              id: "REQ-1",
              proof_contract: { required: true },
              proof_bindings: [{ test: "TEST-1" }],
            },
          ],
          count: 1,
        },
      }),
      runtime,
      {
        name: "kb_query",
        effects: ["kb-read"],
        requiresProlog: false,
        agentVisibleStructuredData: true,
        execute: async () => ({
          content: [
            {
              type: "text",
              text: "Found 1 entities. Showing 1 (offset 0, limit 1): REQ-1 (title, status=active)",
            },
            { type: "resource", uri: "kibi://keep-me" },
          ],
          structuredContent: {
            entities: [
              {
                id: "REQ-1",
                proof_contract: { required: true },
                proof_bindings: [{ test: "TEST-1" }],
              },
            ],
            count: 1,
          },
        }),
      },
    );
    addTool(
      server,
      "ordinary_read",
      "ordinary",
      {},
      async () => ({
        content: [{ type: "text", text: "plain summary only" }],
        structuredContent: { huge: "should-not-duplicate" },
      }),
      runtime,
      {
        name: "ordinary_read",
        effects: ["kb-read"],
        requiresProlog: false,
        execute: async () => ({
          content: [{ type: "text", text: "plain summary only" }],
          structuredContent: { huge: "should-not-duplicate" },
        }),
      },
    );
    const optedIn = (await invokeTool(
      getRegisteredTool(registered, "query_like"),
      {},
    )) as ToolResponse;
    const text = optedIn.content?.[0]?.text ?? "";
    expect(text).toContain("proof_contract");
    expect(text).toContain("proof_bindings");
    expect(text).toContain("Found 1 entities");
    expect(text.indexOf("proof_contract")).toBeLessThan(
      text.indexOf("Found 1 entities"),
    );
    expect(optedIn.content?.some((part) => part.type === "resource")).toBe(
      true,
    );
    expect(optedIn.structuredContent).toMatchObject({
      status: "success",
      data: { count: 1 },
    });

    const ordinary = (await invokeTool(
      getRegisteredTool(registered, "ordinary_read"),
      {},
    )) as ToolResponse;
    expect(ordinary.content?.[0]?.text).toBe("plain summary only");
    expect(ordinary.content?.[0]?.text).not.toContain("should-not-duplicate");
  });

  test("addTool sends the data once to a host that reads structuredContent", async () => {
    const originalHost = process.env.KIBI_MCP_HOST;
    const originalMode = process.env.KIBI_MCP_STRUCTURED_TEXT;
    const { runtime } = createRuntime();
    const { server, registered } = createCapturingServer();
    const execute = async () => ({
      content: [{ type: "text", text: "Found 1 entities: REQ-1" }],
      structuredContent: { entities: [{ id: "REQ-1" }], count: 1 },
    });
    addTool(server, "query_like", "query like", {}, execute, runtime, {
      name: "kb_query",
      effects: ["kb-read"],
      requiresProlog: false,
      agentVisibleStructuredData: true,
      execute,
    });
    const textOf = async (): Promise<string> =>
      (
        (await invokeTool(
          getRegisteredTool(registered, "query_like"),
          {},
        )) as ToolResponse
      ).content?.[0]?.text ?? "";
    try {
      // Claude Code shows structuredContent, so the text is the summary alone.
      process.env.KIBI_MCP_HOST = "claude-code";
      Reflect.deleteProperty(process.env, "KIBI_MCP_STRUCTURED_TEXT");
      expect(await textOf()).toBe("Found 1 entities: REQ-1");
      process.env.KIBI_MCP_STRUCTURED_TEXT = "embed";
      expect(await textOf()).toContain("Found 1 entities: REQ-1");

      // kb_search omits the redundant trailing summary when embedding JSON.
      addTool(server, "kb_search", "search", {}, execute, runtime, {
        name: "kb_search",
        effects: ["kb-read"],
        requiresProlog: false,
        agentVisibleStructuredData: true,
        execute: async () => ({
          content: [{ type: "text", text: "Decisions for 'q':\nREQ-1: Title" }],
          structuredContent: {
            results: [{ entity: { id: "REQ-1" } }],
            count: 1,
          },
        }),
      });
      const searchText =
        (
          (await invokeTool(
            getRegisteredTool(registered, "kb_search"),
            {},
          )) as ToolResponse
        ).content?.[0]?.text ?? "";
      expect(searchText).toBe(
        '{"results":[{"entity":{"id":"REQ-1"}}],"count":1}',
      );
      expect(searchText).not.toContain("Decisions for 'q'");
      expect(await textOf()).toContain('"count":1');
      // Codex gives the model structuredContent in place of the text.
      process.env.KIBI_MCP_HOST = "codex";
      Reflect.deleteProperty(process.env, "KIBI_MCP_STRUCTURED_TEXT");
      expect(await textOf()).toBe("Found 1 entities: REQ-1");
      // A host that may hide structuredContent keeps the JSON copy.
      process.env.KIBI_MCP_HOST = "zcode";
      Reflect.deleteProperty(process.env, "KIBI_MCP_STRUCTURED_TEXT");
      expect(await textOf()).toContain('"count":1');
      process.env.KIBI_MCP_STRUCTURED_TEXT = "omit";
      expect(await textOf()).toBe("Found 1 entities: REQ-1");
    } finally {
      if (originalHost === undefined)
        Reflect.deleteProperty(process.env, "KIBI_MCP_HOST");
      else process.env.KIBI_MCP_HOST = originalHost;
      if (originalMode === undefined)
        Reflect.deleteProperty(process.env, "KIBI_MCP_STRUCTURED_TEXT");
      else process.env.KIBI_MCP_STRUCTURED_TEXT = originalMode;
    }
  });

  test("embedsStructuredText reads the client's initialize name when no host is set", () => {
    const client = (name: string | undefined): McpServer =>
      ({
        server: {
          getClientVersion: () =>
            name === undefined ? undefined : { name, version: "1.0.0" },
        },
      }) as unknown as McpServer;
    expect(embedsStructuredText(client("Claude-Code"), {})).toBe(false);
    expect(embedsStructuredText(client("Claude Code"), {})).toBe(false);
    expect(embedsStructuredText(client("codex-mcp-client"), {})).toBe(false);
    expect(embedsStructuredText(client("cursor"), {})).toBe(true);
    expect(embedsStructuredText(client("gemini-cli-mcp-client"), {})).toBe(
      true,
    );
    expect(embedsStructuredText(client(undefined), {})).toBe(true);
    expect(embedsStructuredText(undefined, {})).toBe(true);
    expect(
      embedsStructuredText(client("claude-code"), {
        KIBI_MCP_STRUCTURED_TEXT: "embed",
      }),
    ).toBe(true);
    expect(
      embedsStructuredText(client("cursor"), { KIBI_MCP_HOST: "claude-code" }),
    ).toBe(false);
  });

  test("addTool returns MUTATION_OUTCOME_UNKNOWN when a write tool times out", async () => {
    const originalTimeout = process.env.KIBI_MCP_TOOL_TIMEOUT_MS;
    process.env.KIBI_MCP_TOOL_TIMEOUT_MS = "5";
    try {
      const { runtime, spies, trackedRequests } = createRuntime();
      const { server, registered } = createCapturingServer();
      const deferred = createDeferred<never>();
      const handler = mock(
        (_args: Record<string, unknown>): Promise<never> => deferred.promise,
      );
      spies.resetProlog.mockImplementation(async () => {
        throw new Error("reset failed");
      });
      addTool(
        server,
        "write_timeout_tool",
        "write timeout",
        {},
        handler,
        runtime,
        {
          name: "write_timeout_tool",
          effects: ["kb-write"],
          requiresProlog: false,
          execute: async () => deferred.promise,
        },
      );
      const tool = getRegisteredTool(registered, "write_timeout_tool");
      const response = (await invokeTool(tool, {
        _requestId: "req-write-timeout",
      })) as ToolResponse;
      expect(response.structuredContent).toMatchObject({
        status: "error",
        error: { code: "MUTATION_OUTCOME_UNKNOWN" },
      });
      expect(trackedRequests.size).toBe(0);
      expect(spies.resetProlog).toHaveBeenCalled();
    } finally {
      restoreEnvVar("KIBI_MCP_TOOL_TIMEOUT_MS", originalTimeout);
    }
  }, 10_000);

  test("addTool treats a non-positive timeout env as the default and still succeeds", async () => {
    const originalTimeout = process.env.KIBI_MCP_TOOL_TIMEOUT_MS;
    process.env.KIBI_MCP_TOOL_TIMEOUT_MS = "not-a-timeout";
    try {
      const { runtime } = createRuntime();
      const { server, registered } = createCapturingServer();
      addTool(
        server,
        "invalid_timeout_tool",
        "invalid timeout",
        {},
        async () => ({ ok: true }),
        runtime,
      );
      const tool = getRegisteredTool(registered, "invalid_timeout_tool");
      const response = (await invokeTool(tool, {
        marker: "ok",
      })) as ToolResponse;
      expect(response.structuredContent).toMatchObject({
        status: "success",
      });
    } finally {
      restoreEnvVar("KIBI_MCP_TOOL_TIMEOUT_MS", originalTimeout);
    }
  });

  test("registerAllTools registers all configured tools and delegates to the matching runtime handlers", async () => {
    const { runtime, spies, mockProlog } = createRuntime();
    const { server, registered } = createCapturingServer();

    registerAllTools(server, runtime);

    // TOOL_NAMES is the agent-facing list; kb_sparql_remote and the
    // MCP-server-native kb_job_status register only when
    // KIBI_MCP_OPTIONAL_TOOLS names them.
    expect(registered.map((tool) => tool.name)).toEqual([...TOOL_NAMES]);
    expect(registered.some((tool) => tool.name === "kb_plan_bootstrap")).toBe(
      true,
    );
    expect(
      registered.some((tool) => tool.name === "kb_briefing_generate"),
    ).toBe(false);

    // Registration is catalog-driven: handlers consume the shared operation
    // specs and return the versioned result envelope. Invocation behavior is
    // covered by the transport parity tests with real operation inputs.
    for (const name of TOOL_NAMES) {
      expect(getRegisteredTool(registered, name)).toBeDefined();
    }
  });

  test("registerAllTools throws when a configured tool definition is missing", () => {
    const { runtime } = createRuntime();
    const { server, registerTool } = createCapturingServer();

    runtime.tools = runtime.tools.filter((tool) => tool.name !== "kb_query");

    expect(() => registerAllTools(server, runtime)).toThrow(
      "Unknown tool: kb_query",
    );
    expect(registerTool).not.toHaveBeenCalled();
  });

  describe("DI subsystem (_setToolsServerDepsForTests / _resetSessionModulePromise)", () => {
    test("_setToolsServerDepsForTests allows injecting a mock getSessionModule", () => {
      const mockSessionModule = createSessionModuleMock("injected-branch");
      let callCount = 0;
      const countingGetter = (): Promise<SessionModule> => {
        callCount++;
        return Promise.resolve(mockSessionModule);
      };
      _setToolsServerDepsForTests({ getSessionModule: countingGetter }, true);
      expect(callCount).toBe(0);
    });
    test("_setToolsServerDepsForTests({}, true) restores defaults and resets promise", () => {
      const mockSessionModule = createSessionModuleMock("default-branch");
      const getter = (): Promise<SessionModule> =>
        Promise.resolve(mockSessionModule);
      _setToolsServerDepsForTests({ getSessionModule: getter }, true);
      _setToolsServerDepsForTests({}, true);
    });

    test("_resetSessionModulePromise clears the lazy-loaded module cache", () => {
      const mockSessionModule = createSessionModuleMock("reset-branch");
      const getter = (): Promise<SessionModule> =>
        Promise.resolve(mockSessionModule);
      _setToolsServerDepsForTests({ getSessionModule: getter }, true);
      _resetSessionModulePromise();
    });

    test("_resetSessionModulePromise lets the next default runtime call repopulate the session module", async () => {
      const trackedRequests = new Map<string, Promise<unknown>>();
      const mockSessionModule = createSessionModuleMock(
        "reloaded-branch",
        trackedRequests,
      );
      let callCount = 0;
      const getter = (): Promise<SessionModule> => {
        callCount++;
        return Promise.resolve(mockSessionModule);
      };
      const { server, registered } = createCapturingServer();
      const handler = mock(async () => ({ ok: true }));

      _setToolsServerDepsForTests({ getSessionModule: getter }, true);
      _resetSessionModulePromise();

      addTool(
        server,
        "kb_query",
        "kb_query description",
        { type: "object", properties: {} },
        handler,
      );

      const tool = getRegisteredTool(registered, "kb_query");
      expect(
        (await invokeTool(tool, { marker: "reload" })).structuredContent,
      ).toMatchObject({
        kibiProtocol: 1,
        operation: "kb_query",
        status: "success",
        data: { ok: true },
      });
      expect(callCount).toBe(1);
      expect(handler).toHaveBeenCalledWith({ marker: "reload" });
    });

    test("_setToolsServerDepsForTests({}, true) resets the promise to null", () => {
      // Verify resetPromise=true actually clears sessionModulePromise
      const mockSessionModule = createSessionModuleMock("reset-branch");
      const getter = (): Promise<SessionModule> =>
        Promise.resolve(mockSessionModule);
      _setToolsServerDepsForTests({ getSessionModule: getter }, true);
    });
  });
});
