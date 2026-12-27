import {
  checksWorkingTree,
  requestChecksWorkingTree,
} from "@getkibi/agent-core/bash-command";
import {
  type KbEffect,
  canonicalKbToolName,
  effectiveKbOperation,
  kbCallEffect,
  kibiCliEffect,
  kibiCliOperation,
  reviewedSourceFiles,
} from "@getkibi/agent-core/kb-mcp-tools";

/**
 * Recognize Kibi usage in tool calls so hooks can stay quiet once the agent is
 * already using the knowledge base.
 *
 * Kibi is reachable through two peer surfaces:
 * - MCP tools, which Claude Code reports with a host prefix such as
 *   `mcp__plugin_kibi-claude_kibi__kb_check` or `mcp__kibi__kb_check`;
 * - the project-local CLI through Bash (`kibi check`, `npx --no-install kibi search`).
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
 * `mcp__<server>__kb_check` / `kibi_kb_check` / `kb_check` -> `kb_check`,
 * through the shared kibi-agent-core name rule every host uses.
 */
export function canonicalKbOperation(
  toolName: string | undefined,
): string | undefined {
  // The whole operation must be kb_ plus lowercase letters and underscores;
  // `String(undefined)` never matches.
  const operation = canonicalKbToolName(toolName);
  return /^kb_[a-z_]+$/.test(String(operation)) ? operation : undefined;
}

function payloadOf(toolInput: unknown): Record<string, unknown> {
  if (!isRecord(toolInput)) return {};
  const nested = toolInput.arguments ?? toolInput.args;
  return isRecord(nested) ? nested : toolInput;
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
    // A working-tree-diff or changed check without a source filter covers
    // every edit.
    checkAll:
      check &&
      paths.length === 0 &&
      (payload.includeWorkingTreeDiff === true || payload.changed === true),
  };
}

export function extractMcpKbUsage(
  toolName: string | undefined,
  toolInput: unknown,
): KbUsage | undefined {
  const operation = canonicalKbOperation(toolName);
  if (!operation) return undefined;
  const payload = payloadOf(toolInput);
  // Like the shared extractKbMcpToolCall: kb_record is a kb_upsert write,
  // and a dry run of either only validates, so it records nothing.
  return usageFromPayload(effectiveKbOperation(operation, payload), payload);
}

/**
 * A `git commit` that ran its hooks. With Kibi's pre-commit gate installed,
 * a commit that reached PostToolUse (failures go to PostToolUseFailure)
 * passed `kibi check --staged`.
 */
export function isVerifiedGitCommit(command: string): boolean {
  // `git [-C dir | -c key=value | --flag]... commit` followed by a separator.
  const gitCommit =
    /(?:^|[\s;&|(])git(?:\s+-[Cc]\s+\S+|\s+--?[\w-]+(?:=\S+)?)*\s+commit(?=\s|$|[;&|)])/;
  if (!gitCommit.test(command)) return false;
  return !/\s(?:--no-verify|-n)(?=\s|$)/.test(command);
}

/**
 * Recognize a Kibi CLI call in a Bash command. JSON piped to `--input -` is
 * inspected when it appears inline in the command.
 */
export function extractCliKbUsage(command: string): KbUsage | undefined {
  const operation = kibiCliOperation(command);
  if (!operation) return undefined;

  let payload: Record<string, unknown> = {};
  const inline = /'(\{.*\})'/s.exec(command) ?? /"(\{.*\})"/s.exec(command);
  if (inline) {
    // The group always takes part in a match.
    const json = inline[1] as string;
    try {
      // Text in braces only parses to an object.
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
