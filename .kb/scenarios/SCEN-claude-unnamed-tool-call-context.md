---
title: A host that names no tool calls hears the snippet after the read
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:41:34.052Z'
id: SCEN-claude-unnamed-tool-call-context
type: scenario
expects: success
---
Given a Kibi workspace and a host whose hook payloads carry no tool_use_id, when the agent reads a linked file, then PostToolUse says the requirement rows again, and a session that changed source is told once at stop with a block decision. A Claude Code session gets the rows once and no block.