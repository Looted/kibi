import {
  checksWorkingTree,
  requestChecksWorkingTree,
} from "@getkibi/agent-core/bash-command";
import {
  KIBI_WORKSPACE_ARGUMENT,
  type KbEffect,
  canonicalKbToolName,
  effectiveKbOperation,
  isKibiMcpToolName,
  kbCallEffect,
  kibiCliEffect,
  kibiCliOperation,
  reviewedSourceFiles,
} from "@getkibi/agent-core/kb-mcp-tools";

/**
 * Recognize Kibi usage in Antigravity tool calls so hooks stay quiet once the
 * agent is already consulting the knowledge base, and stamp `workspaceRoot`
 * onto Kibi MCP calls.
 *
 * Kibi is reachable through two peer surfaces:
 * - MCP tools, which Antigravity calls either through the `call_mcp_tool`
 *   wrapper (`{ ServerName: "antigravity_kibi", ToolName: "kb_query",
 *   Arguments: ... }`) or directly (`kb_check`, `kibi_kb_check`,
 *   `mcp_kibi_kb_check`, `mcp__kibi__kb_check`, `antigravity_kibi:kb_check`);
 * - the project-local CLI through `run_command` (`kibi check`,
 *   `npx --no-install kibi search`).
 */

export type KbUsage = {
  /** Canonical operation name, e.g. `kb_check`. */
  operation: string;
  /** Workspace paths the call explored or checked (raw, not yet canonical). */
  paths: string[];
  /** Entity IDs the call read. */
  ids: string[];
  /** What the call writes to the knowledge base (a dry run writes nothing). */
  effect: KbEffect;
  /** True for a check that acknowledges pending edits. */
  check: boolean;
  /** True when a check covered every path (CLI check without a source filter). */
  checkAll: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  if (typeof value === "string") return value.length > 0 ? [value] : [];
  return Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      )
    : [];
}

/**
 * Normalize a Kibi MCP tool name (either a bare `kb_*` tool name inside a
 * `call_mcp_tool` wrapper whose ServerName names kibi, or a direct
 * server-qualified Kibi tool name) to its canonical `kb_*` operation name.
 * Tools from non-Kibi servers (such as `mcp__docs__kb_search`) return undefined.
 */
export function canonicalKbOperation(
  toolName: string | undefined,
): string | undefined {
  if (!toolName) return undefined;
  const trimmed = toolName.trim();
  if (/^kb_[a-z_]+$/.test(trimmed)) return trimmed;
  if (isKibiMcpToolName(trimmed)) {
    const shared = canonicalKbToolName(trimmed);
    return shared && /^kb_[a-z_]+$/.test(shared) ? shared : undefined;
  }
  if (trimmed.includes(":")) {
    const colonIndex = trimmed.lastIndexOf(":");
    const server = trimmed.slice(0, colonIndex);
    const tail = trimmed.slice(colonIndex + 1);
    if (!/kibi/i.test(server)) return undefined;
    return /^kb_[a-z_]+$/.test(tail) ? tail : undefined;
  }
  const kibiPrefixed = /^kibi_(kb_[a-z_]+)$/i.exec(trimmed);
  if (kibiPrefixed?.[1]) return kibiPrefixed[1];
  const mcpMatch = /^mcp_[^_]*(?:_[^_]*)*kibi[^_]*_(kb_[a-z_]+)$/i.exec(
    trimmed,
  );
  return mcpMatch?.[1];
}

/** True when a direct tool name explicitly identifies a Kibi server/prefix. */
function isDirectKibiToolName(toolName: string | undefined): boolean {
  if (!toolName) return false;
  const trimmed = toolName.trim();
  if (/^kb_[a-z_]+$/.test(trimmed)) return false;
  return canonicalKbOperation(trimmed) !== undefined;
}

type UnwrappedMcpCall = {
  operation: string;
  payload: Record<string, unknown>;
  wrapped: boolean;
  argumentsKey?: "Arguments" | "arguments";
  argumentsAsJsonString?: boolean;
};

function parseArgumentsField(raw: unknown): {
  parsed: Record<string, unknown>;
  asString: boolean;
} {
  if (isRecord(raw)) return { parsed: raw, asString: false };
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) return { parsed, asString: true };
    } catch {
      // Unparseable JSON string; leave empty.
    }
    return { parsed: {}, asString: true };
  }
  return { parsed: {}, asString: false };
}

function firstStringField(
  record: Record<string, unknown>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string") return value;
  }
  return undefined;
}

/**
 * Unwrap an Antigravity `call_mcp_tool` invocation or a direct `kb_*` MCP tool
 * call into its canonical Kibi operation and argument payload.
 */
export function unwrapKibiMcpCall(
  toolName: string | undefined,
  toolArgs: unknown,
): UnwrappedMcpCall | undefined {
  if (toolName === "call_mcp_tool" && isRecord(toolArgs)) {
    const innerName = firstStringField(toolArgs, ["ToolName", "toolName"]);
    const serverName = firstStringField(toolArgs, ["ServerName", "serverName"]);
    if (!serverName || !/kibi/i.test(serverName)) return undefined;
    const operation = canonicalKbOperation(innerName);
    if (!operation) return undefined;
    const argumentsKey: "Arguments" | "arguments" =
      !("Arguments" in toolArgs) && "arguments" in toolArgs
        ? "arguments"
        : "Arguments";
    const { parsed, asString } = parseArgumentsField(toolArgs[argumentsKey]);
    return {
      operation,
      payload: parsed,
      wrapped: true,
      argumentsKey,
      argumentsAsJsonString: asString,
    };
  }

  if (!isDirectKibiToolName(toolName)) return undefined;
  const operation = canonicalKbOperation(toolName);
  if (!operation) return undefined;
  const payload = payloadOf(toolArgs);
  return { operation, payload, wrapped: false };
}

/**
 * Return the shallow `overwrite` object stamping `workspaceRoot` when the call
 * targets a Kibi MCP operation and `workspaceRoot` is not already set;
 * otherwise undefined.
 */
export function workspaceOverwrite(
  toolName: string | undefined,
  toolArgs: unknown,
  workspaceRoot: string | undefined,
): Record<string, unknown> | undefined {
  if (!workspaceRoot) return undefined;
  const unwrapped = unwrapKibiMcpCall(toolName, toolArgs);
  if (!unwrapped) return undefined;
  const existing = unwrapped.payload[KIBI_WORKSPACE_ARGUMENT];
  if (typeof existing === "string" && existing.trim().length > 0) {
    return undefined;
  }
  if (unwrapped.wrapped) {
    const updated = {
      ...unwrapped.payload,
      [KIBI_WORKSPACE_ARGUMENT]: workspaceRoot,
    };
    const key = unwrapped.argumentsKey ?? "Arguments";
    return {
      [key]: unwrapped.argumentsAsJsonString
        ? JSON.stringify(updated)
        : updated,
    };
  }
  return { [KIBI_WORKSPACE_ARGUMENT]: workspaceRoot };
}

function payloadOf(toolArgs: unknown): Record<string, unknown> {
  if (!isRecord(toolArgs)) return {};
  const nested = toolArgs.arguments ?? toolArgs.args ?? toolArgs.Arguments;
  if (isRecord(nested)) return nested;
  if (typeof nested === "string") {
    try {
      const parsed: unknown = JSON.parse(nested);
      if (isRecord(parsed)) return parsed;
    } catch {
      // Ignore malformed JSON.
    }
  }
  return toolArgs;
}

function usageFromPayload(
  operation: string,
  payload: Record<string, unknown>,
): KbUsage {
  const paths = [
    ...strings(payload.sourceFile),
    ...strings(payload.sourceFiles),
  ];
  if (Array.isArray(payload.sourceLocations)) {
    for (const location of payload.sourceLocations) {
      if (isRecord(location)) paths.push(...strings(location.path));
    }
  }
  const ids = [...strings(payload.id), ...strings(payload.ids)];
  // A review's result carries the commit gate's verdict on its files.
  const reviewed = reviewedSourceFiles(operation, payload);
  if (reviewed.length > 0)
    return {
      operation,
      paths: reviewed,
      ids,
      effect: kbCallEffect(operation, payload),
      check: true,
      checkAll: false,
    };
  // A check of the index or a commit range leaves pending edits pending.
  const check = operation === "kb_check" && requestChecksWorkingTree(payload);
  return {
    operation,
    paths,
    ids,
    effect: kbCallEffect(operation, payload),
    check,
    checkAll:
      check &&
      paths.length === 0 &&
      (payload.includeWorkingTreeDiff === true || payload.changed === true),
  };
}

export function extractMcpKbUsage(
  toolName: string | undefined,
  toolArgs: unknown,
): KbUsage | undefined {
  const unwrapped = unwrapKibiMcpCall(toolName, toolArgs);
  if (!unwrapped) return undefined;
  return usageFromPayload(
    effectiveKbOperation(unwrapped.operation, unwrapped.payload),
    unwrapped.payload,
  );
}

/**
 * A `git commit` that ran its hooks. With Kibi's pre-commit gate installed,
 * a commit that succeeded passed `kibi check --staged`.
 */
export function isVerifiedGitCommit(command: string): boolean {
  const gitCommit =
    /(?:^|[\s;&|(])git(?:\s+-[Cc]\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+commit(?=\s|$|[;&|)])/;
  if (!gitCommit.test(command)) return false;
  return !/\s(?:--no-verify|-n)(?=\s|$)/.test(command);
}

/**
 * Recognize a Kibi CLI call in a shell command. JSON piped to `--input -` is
 * inspected when it appears inline in the command.
 */
export function extractCliKbUsage(command: string): KbUsage | undefined {
  const operation = kibiCliOperation(command);
  if (!operation) return undefined;

  let payload: Record<string, unknown> = {};
  const inline = /'(\{.*\})'/s.exec(command) ?? /"(\{.*\})"/s.exec(command);
  if (inline) {
    const json = inline[1] as string;
    try {
      payload = JSON.parse(json) as Record<string, unknown>;
    } catch {
      // Shell-escaped JSON the hook cannot decode: fall back to flags.
    }
  }
  const usage = usageFromPayload(operation, payload);
  // The command, not only its inline JSON, tells what the call writes.
  usage.effect = kibiCliEffect(command);
  if (operation === "kb_check") {
    if (!checksWorkingTree(command)) {
      usage.check = false;
      usage.checkAll = false;
    } else if (usage.check && usage.paths.length === 0) usage.checkAll = true;
  }
  return usage;
}
