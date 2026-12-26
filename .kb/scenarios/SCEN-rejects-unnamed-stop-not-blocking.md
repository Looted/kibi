---
title: A context-only Stop reminder for unnamed calls is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:14:57.183Z'
id: SCEN-rejects-unnamed-stop-not-blocking
type: scenario
---
Given a session with a tool call that has no tool_use_id, when the Stop reminder is given as context instead of a block decision, then the test fails.