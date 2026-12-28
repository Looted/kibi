import fs from "node:fs";
import path from "node:path";

import { describe, expect, test } from "bun:test";

const hooksJsonPath = path.resolve(
  import.meta.dir,
  "..",
  "hooks",
  "hooks.json",
);
const projectSettingsPath = path.resolve(
  import.meta.dir,
  "..",
  "..",
  "..",
  ".claude",
  "settings.json",
);

type MatcherEntry = { matcher?: string };

function matcherOf(file: string, event: "PreToolUse" | "PostToolUse"): string {
  const config = JSON.parse(fs.readFileSync(file, "utf8")) as {
    hooks: Record<string, MatcherEntry[]>;
  };
  const matcher = config.hooks[event]?.[0]?.matcher;
  if (matcher === undefined) throw new Error(`${file} has no ${event} matcher`);
  return matcher;
}

// Claude Code tests a matcher with characters beyond letters, digits, `_`, `-`,
// spaces, `,` and `|` as an unanchored regular expression, so the tool-name
// alternatives are wrapped in `^(...)$`: unanchored, `Write` also matched
// `TodoWrite` and started the hook runner for it.
const NOT_MATCHED = [
  "TodoWrite",
  "WriteFile",
  "NotebookRead",
  "Agent",
  "read",
  "mcp__other__tool",
  "mcp__kibi__other",
  "mcp__kibi__xkb_search",
];
const MCP_KB_TOOLS = [
  "mcp__kibi__kb_search",
  "mcp__plugin_kibi_kibi__kb_check",
  "mcp__plugin_kibi-claude_kibi__kb_status",
];

// The pull request tools, which the hook refuses while an assumption is open,
// under Claude Code's names and Droid's.
const PR_TOOLS = [
  "mcp__github__create_pull_request",
  "mcp__github__update_pull_request",
  "mcp__github__mark_pull_request_ready_for_review",
  "github___create_pull_request",
];

// The plugin also runs on Factory Droid, which tests a regular expression
// against its own tool names (`Execute`, `Create`, `ApplyPatch`,
// `<server>___<tool>`) and shows PreToolUse context to nobody, so reads and
// searches have a PostToolUse too. The repository's own settings mirror the
// plugin, so this checkout runs the matchers it ships.
const EDITS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const READS = ["Read", "Grep", "Glob"];
const DROID_TOOLS = [
  "Execute",
  "Create",
  "ApplyPatch",
  "kibi__kb_search",
  "kibi___kb_search",
];
const PRE_TOOLS = [...READS, ...EDITS, "Bash", "Skill", ...DROID_TOOLS];
const POST_TOOLS = [...READS, ...EDITS, "Bash", ...DROID_TOOLS];

const PRE =
  "^(Read|Edit|MultiEdit|Write|NotebookEdit|Grep|Glob|Bash|Skill|Execute|Create|ApplyPatch|.*__kb_.*|.*__(create_pull_request|update_pull_request|[a-z_]*pull_request_ready[a-z_]*|mark_ready_for_review))$";
const POST =
  "^(Read|Grep|Glob|Edit|MultiEdit|Write|NotebookEdit|Bash|Execute|Create|ApplyPatch|.*__kb_.*)$";

describe.each([
  { label: "plugin hooks.json", file: hooksJsonPath },
  { label: "project .claude/settings.json", file: projectSettingsPath },
])("Claude tool matchers in $label", ({ file }) => {
  test("PreToolUse matches exactly the read, edit, search and kb tools", () => {
    const matcher = matcherOf(file, "PreToolUse");
    expect(matcher).toBe(PRE);
    const re = new RegExp(matcher);
    for (const tool of [...PRE_TOOLS, ...MCP_KB_TOOLS, ...PR_TOOLS]) {
      expect(re.test(tool), tool).toBe(true);
    }
    for (const tool of NOT_MATCHED) expect(re.test(tool), tool).toBe(false);
  });

  test("PostToolUse matches exactly the tools that have something to say after", () => {
    const matcher = matcherOf(file, "PostToolUse");
    expect(matcher).toBe(POST);
    const re = new RegExp(matcher);
    for (const tool of [...POST_TOOLS, ...MCP_KB_TOOLS]) {
      expect(re.test(tool), tool).toBe(true);
    }
    for (const tool of [...NOT_MATCHED, "Skill"]) {
      expect(re.test(tool), tool).toBe(false);
    }
  });
});
