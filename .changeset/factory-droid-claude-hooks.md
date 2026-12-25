---
"kibi-claude": patch
"@getkibi/agent-core": patch
---

<!-- release: new, highlight -->

**The `kibi-claude` plugin works in Factory Droid.** Install it with `droid plugin install kibi-claude@kibi`; requirement snippets and firm-requirement warnings reach the agent right after the read, search, command or edit, and the stop reminder continues the turn once.

Technical summary: a host whose tool calls carry no `tool_use_id` gets the PreToolUse context again from PostToolUse (which now also matches `Read`, `Grep` and `Glob`) and the Stop reminder as a `block` decision. `Execute`, `Create`, `ApplyPatch`, `old_str`/`new_str` and `<server>__kb_*` MCP names are understood. Claude Code names every call, so it keeps one snippet and a Stop reminder as context. <!-- test: packages/claude/tests/compatible-host.test.ts::Claude Code gets the Stop reminder as context, never a block --> The session brief no longer spells out Claude Code's MCP tool and skill prefixes.
