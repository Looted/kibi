/**
 * Codex-shaped transcript items shared by every non-Codex SkillOpt host.
 * A host converts its own stream into these items so evidence replay,
 * trust-plane scans and scoring stay host-independent.
 */

export const KIBI_MCP_SERVER = "kibi";

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function number(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function hostToolItem(
  id: string,
  name: string,
  input: JsonRecord,
  result: JsonRecord | null,
  failed: boolean,
): JsonRecord {
  const status =
    result === null ? "in_progress" : failed ? "failed" : "completed";
  const mcpPrefix = `mcp__${KIBI_MCP_SERVER}__`;
  if (name.startsWith(mcpPrefix)) {
    return mcpToolItem(id, name.slice(mcpPrefix.length), input, result, {
      status,
      failed,
    });
  }
  // Host tool output is kept, like Codex command output, so hidden-marker
  // and private-path scans see what the target actually read.
  const output =
    result === null ? {} : { aggregated_output: resultText(result) };
  return { ...builtinToolItem(id, name, input, status), ...output };
}

function resultText(result: JsonRecord): string {
  const content = Array.isArray(result.content) ? result.content : [];
  return content
    .map((entry) =>
      isRecord(entry) && typeof entry.text === "string"
        ? entry.text
        : JSON.stringify(entry),
    )
    .join("\n");
}

export function mcpToolItem(
  id: string,
  tool: string,
  input: JsonRecord,
  result: JsonRecord | null,
  state: Readonly<{ status: string; failed: boolean }>,
): JsonRecord {
  const { status, failed } = state;
  return {
    id,
    type: "mcp_tool_call",
    server: KIBI_MCP_SERVER,
    tool,
    arguments: input,
    status,
    ...(result === null ? {} : failed ? { error: result } : { result }),
  };
}

export function builtinToolItem(
  id: string,
  name: string,
  input: JsonRecord,
  status: string,
): JsonRecord {
  if (name === "Edit" || name === "Write" || name === "NotebookEdit") {
    const path = input.file_path ?? input.notebook_path;
    return {
      id,
      type: "file_change",
      tool: name,
      changes:
        typeof path === "string" ? [{ path, kind: name.toLowerCase() }] : [],
      status,
    };
  }
  if (name === "Read" || name === "Grep" || name === "Glob") {
    const path = input.file_path ?? input.path;
    return {
      id,
      type: "file_read",
      tool: name,
      ...(typeof path === "string" ? { path } : {}),
      ...(typeof input.pattern === "string" ? { pattern: input.pattern } : {}),
      status,
    };
  }
  if (name === "Bash") {
    return {
      id,
      type: "command_execution",
      command: typeof input.command === "string" ? input.command : "",
      status,
    };
  }
  if (name === "WebFetch" || name === "WebSearch") {
    return { id, type: "web_search", tool: name, arguments: input, status };
  }
  return { id, type: "host_tool_call", name, arguments: input, status };
}

/** Host-reported USD total from a converted transcript (0 when absent). */
export function hostReportedCostUsd(normalizedTranscript: string): number {
  let total = 0;
  for (const line of normalizedTranscript.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const event: unknown = JSON.parse(line);
      if (
        isRecord(event) &&
        (event.type === "turn.completed" || event.type === "turn.failed")
      ) {
        total += number(event.host_reported_cost_usd);
      }
    } catch {
      // Not JSON.
    }
  }
  return total;
}
