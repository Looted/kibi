/**
 * MCP tools the evaluator broker advertises and forwards: the Kibi MCP
 * server's default full list (`MCP_TOOL_ORDER` in
 * `packages/mcp/src/tools-config.ts`, same order), so a cell sees every tool
 * the skills teach, including `kb_record` and `kb_review_firm_edit`.
 * `tests/mcp-broker.test.ts` fails when the two lists differ. Narrower
 * catalog operations are reached through `kb_skills` (`action`), `kb_model`
 * (`mode`), and `kb_upsert` (`dryRun: true`). See `mcp-tool-names.ts` for how
 * trace calls map back to catalog operation names.
 */
export const REQUIRED_KIBI_TOOLS = [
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

type ToolDescriptor = Readonly<{ name: string } & Record<string, unknown>>;
type ToolListResponse = Readonly<{
  jsonrpc: unknown;
  id: unknown;
  result: Readonly<
    { tools: readonly ToolDescriptor[] } & Record<string, unknown>
  >;
}> &
  Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isToolDescriptor(value: unknown): value is ToolDescriptor {
  return isRecord(value) && typeof value.name === "string";
}

export function filterAdvertisedTools(
  message: Readonly<Record<string, unknown>>,
): ToolListResponse {
  const result = message.result;
  if (!isRecord(result) || !Array.isArray(result.tools)) {
    throw new TypeError("tools_list_response_missing_tools");
  }
  const available = new Map(
    result.tools.filter(isToolDescriptor).map((tool) => [tool.name, tool]),
  );
  const tools = REQUIRED_KIBI_TOOLS.flatMap((name) => {
    const tool = available.get(name);
    return tool === undefined ? [] : [tool];
  });
  if (tools.length !== REQUIRED_KIBI_TOOLS.length) {
    throw new McpBrokerError("startup");
  }
  return {
    ...message,
    jsonrpc: message.jsonrpc,
    id: message.id,
    result: { ...result, tools },
  };
}

type BrokerLaunch = Readonly<{
  command: string;
  args: readonly string[];
  cwd: string;
}>;

export type BrokerOptions = Readonly<{
  downstream: BrokerLaunch;
  tracePath: string;
  scriptedUserPath?: string;
  startupTimeoutMs: number;
  toolTimeoutMs: number;
  killGraceMs: number;
}>;

export class McpBrokerError extends Error {
  readonly name = "McpBrokerError";

  constructor(
    readonly kind: "startup" | "timeout" | "protocol" | "server_exit",
  ) {
    super(`mcp_broker_${kind}`);
  }
}
