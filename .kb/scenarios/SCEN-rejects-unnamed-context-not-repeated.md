---
title: An unnamed call that loses its context is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:14:44.911Z'
id: SCEN-rejects-unnamed-context-not-repeated
type: scenario
---
Given a tool call whose payload has no tool_use_id, when the PostToolUse output lacks the context of the PreToolUse hook, then the test fails.