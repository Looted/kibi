---
title: A block or repeat for named calls is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:15:09.606Z'
id: SCEN-rejects-named-calls-block-or-repeat
type: scenario
---
Given tool calls that all carry a tool_use_id, when a hook blocks at stop or repeats context, then the test fails.