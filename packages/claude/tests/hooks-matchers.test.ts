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

// The plugin also runs on Factory Droid, which tests a regular expression
// against its own tool names (`Execute`, `Create`, `ApplyPatch`,
// `<server>___<tool>`) and shows PreToolUse context to nobody, so reads and
// searches have a PostToolUse too. The repository's own settings are for
// Claude Code alone.
const EDITS = ["Edit", "MultiEdit", "Write", "NotebookEdit"];
const READS = ["Read", "Grep", "Glob"];
const DROID_TOOLS = [
  "Execute",
  "Create",
  "ApplyPatch",
  "kibi__kb_search",
  "kibi___kb_search",
];

describe.each([
  {
    label: "plugin hooks.json",
    file: hooksJsonPath,
    pre: "^(Read|Edit|MultiEdit|Write|NotebookEdit|Grep|Glob|Bash|Skill|Execute|Create|ApplyPatch|.*__kb_.*)$",
    post: "^(Read|Grep|Glob|Edit|MultiEdit|Write|NotebookEdit|Bash|Execute|Create|ApplyPatch|.*__kb_.*)$",
    preTools: [...READS, ...EDITS, "Bash", "Skill", ...DROID_TOOLS],
    postTools: [...READS, ...EDITS, "Bash", ...DROID_TOOLS],
  },
  {
    label: "project .claude/settings.json",
    file: projectSettingsPath,
    pre: "^(Read|Edit|MultiEdit|Write|NotebookEdit|Grep|Glob|Bash|Skill|mcp__.*__kb_.*)$",
    post: "^(Edit|MultiEdit|Write|NotebookEdit|Bash|mcp__.*__kb_.*)$",
    preTools: [...READS, ...EDITS, "Bash", "Skill"],
    postTools: [...EDITS, "Bash"],
  },
])("Claude tool matchers in $label", ({ file, pre, post, ...tools }) => {
  test("PreToolUse matches exactly the read, edit, search and kb tools", () => {
    const matcher = matcherOf(file, "PreToolUse");
    expect(matcher).toBe(pre);
    const re = new RegExp(matcher);
    for (const tool of [...tools.preTools, ...MCP_KB_TOOLS]) {
      expect(re.test(tool), tool).toBe(true);
    }
    for (const tool of NOT_MATCHED) expect(re.test(tool), tool).toBe(false);
  });

  test("PostToolUse matches exactly the tools that have something to say after", () => {
    const matcher = matcherOf(file, "PostToolUse");
    expect(matcher).toBe(post);
    const re = new RegExp(matcher);
    for (const tool of [...tools.postTools, ...MCP_KB_TOOLS]) {
      expect(re.test(tool), tool).toBe(true);
    }
    const silent = tools.postTools.includes("Read") ? [] : READS;
    for (const tool of [...NOT_MATCHED, ...silent, "Skill"]) {
      expect(re.test(tool), tool).toBe(false);
    }
  });
});
