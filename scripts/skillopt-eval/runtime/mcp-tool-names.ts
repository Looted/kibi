/**
 * The Kibi MCP server reaches some catalog operations through consolidated
 * tools: `kb_model` dispatches by `mode`, `kb_skills` by `action`, and
 * `kb_upsert` with `dryRun: true`
 * is the read-only validation preflight. Its diagnostic usage log records the
 * routed catalog operation name, so evaluator evidence normalizes broker trace
 * calls the same way before comparing them with rubric predicates and usage
 * receipts. Keep this mapping identical to `routedOperationName` in
 * `packages/mcp/src/diagnostics.ts`.
 */
export const MODEL_MODE_OPERATIONS: Readonly<Record<string, string>> = {
  analyze: "kb_semantic_advisor",
  requirement: "kb_model_requirement",
  predicates: "kb_suggest_predicates",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function routedOperationName(
  toolName: string,
  args: Readonly<Record<string, unknown>>,
): string {
  if (toolName === "kb_model" && typeof args.mode === "string") {
    return MODEL_MODE_OPERATIONS[args.mode] ?? toolName;
  }
  if (toolName === "kb_skills") {
    if (args.action === "list") return "kb_skills_list";
    if (args.action === "load") return "kb_skills_load";
    if (args.action === "read") return "kb_skills_read";
  }
  if (toolName === "kb_upsert" && args.dryRun === true) {
    return "kb_validate_upsert";
  }
  return toolName;
}

/**
 * The operation name a protocol rubric scores a call under. Rubrics, signals
 * and contracts name `kb_upsert` for "record this rule", and a committed
 * `kb_record` is the same write: Kibi builds one `kb_upsert` payload from the
 * stated rule and runs it, then `kb_check` over the change. The skills teach
 * `kb_record` as the way to record a stated rule, so a call that records the
 * rule that way satisfies every step that asks for the write, and is refused
 * everywhere a `kb_upsert` is forbidden (read-only cases, before discovery,
 * unapproved bootstrap writes). The equivalence is one-directional and
 * narrow:
 * - it does not change what the final state must contain, which is read from
 *   the knowledge base, not from the call;
 * - `kb_record` with `dryRun: true` writes nothing and stays `kb_record`;
 * - `kb_review_firm_edit` stays itself: it writes a review receipt, not the
 *   knowledge base, so it is neither a `kb_upsert` nor a mutation during
 *   discovery, and no protocol forbids it.
 * The usage-receipt reconciliation keeps `routedOperationName`, because the
 * server's usage log records `kb_record` under its own name.
 */
export function scoredOperationName(
  toolName: string,
  args: Readonly<Record<string, unknown>>,
): string {
  const routed = routedOperationName(toolName, args);
  return routed === "kb_record" && args.dryRun !== true ? "kb_upsert" : routed;
}

/** Arguments of a JSON-RPC `tools/call` request payload, or `{}`. */
export function toolCallArguments(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload) || !isRecord(payload.params)) return {};
  return isRecord(payload.params.arguments) ? payload.params.arguments : {};
}

const OPERATION_MCP_TOOLS: Readonly<Record<string, string>> = {
  kb_semantic_advisor: "kb_model",
  kb_model_requirement: "kb_model",
  kb_suggest_predicates: "kb_model",
  kb_validate_upsert: "kb_upsert",
  kb_skills_list: "kb_skills",
  kb_skills_load: "kb_skills",
  kb_skills_read: "kb_skills",
};

/** The default MCP tool that reaches a catalog operation. */
export function mcpToolForOperation(operation: string): string {
  return OPERATION_MCP_TOOLS[operation] ?? operation;
}
