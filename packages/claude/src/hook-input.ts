/**
 * Hook input in Claude Code's format (JSON on stdin), as Claude Code and
 * hosts that install Claude Code plugins send it. Only the fields the runner
 * uses are parsed; everything else is ignored so newer hosts stay compatible.
 * Tool names and fields a compatible host spells differently are rewritten to
 * Claude Code's, so the rest of the runner knows one spelling.
 */
export type HookInput = {
  event: string;
  sessionId?: string;
  cwd?: string;
  toolName?: string;
  toolInput?: unknown;
  /**
   * The host's id of the tool call. Claude Code names every call; a host that
   * sends none is not relied on to show the context a PreToolUse or Stop hook
   * returns.
   */
  callId?: string;
  /** Stop: true when the conversation already continued because of a Stop hook. */
  stopHookActive?: boolean;
  /** SessionStart: startup | resume | clear | compact. */
  source?: string;
  /** UserPromptSubmit: the text the person submitted. */
  prompt?: string;
};

function readString(
  record: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

/**
 * Tool names of compatible hosts that stand for a Claude Code tool (Factory
 * Droid: `Execute` runs a shell command, `Create` writes a new file).
 */
const TOOL_ALIASES: ReadonlyMap<string | undefined, string> = new Map([
  ["Execute", "Bash"],
  ["Create", "Write"],
]);

/**
 * Input fields a compatible host spells differently, by Claude Code name.
 * Maps, not object literals, so a tool or field named like an Object
 * prototype member (`constructor`) is never read as an alias.
 */
const FIELD_ALIASES: ReadonlyMap<
  string | undefined,
  ReadonlyMap<string, string>
> = new Map([
  [
    "Edit",
    new Map([
      ["old_str", "old_string"],
      ["new_str", "new_string"],
      ["change_all", "replace_all"],
    ]),
  ],
  [
    "Grep",
    new Map([
      ["glob_pattern", "glob"],
      ["case_insensitive", "-i"],
    ]),
  ],
]);

function withClaudeFields(
  toolName: string | undefined,
  toolInput: unknown,
): unknown {
  const aliases = FIELD_ALIASES.get(toolName);
  if (!aliases || typeof toolInput !== "object" || toolInput === null)
    return toolInput;
  return Object.fromEntries(
    Object.entries(toolInput).map(([key, value]) => [
      aliases.get(key) ?? key,
      value,
    ]),
  );
}

export function parseHookInput(raw: unknown): HookInput {
  // Only null and undefined cannot be indexed; any other value that is not a
  // record (a string, a number, an array) has none of these fields.
  const input = (raw ?? {}) as Record<string, unknown>;
  const parsed: HookInput = {
    event: readString(input, "hook_event_name") ?? "",
  };
  const sessionId = readString(input, "session_id");
  const cwd = readString(input, "cwd");
  const hostTool = readString(input, "tool_name");
  const toolName = TOOL_ALIASES.get(hostTool) ?? hostTool;
  const callId = readString(input, "tool_use_id");
  const source = readString(input, "source");
  if (sessionId !== undefined) parsed.sessionId = sessionId;
  if (cwd !== undefined) parsed.cwd = cwd;
  if (toolName !== undefined) parsed.toolName = toolName;
  const prompt = readString(input, "prompt");
  if (source !== undefined) parsed.source = source;
  if (prompt !== undefined) parsed.prompt = prompt;
  if (callId !== undefined) parsed.callId = callId;
  if (input.tool_input !== undefined)
    parsed.toolInput = withClaudeFields(toolName, input.tool_input);
  if (input.stop_hook_active === true) parsed.stopHookActive = true;
  return parsed;
}
