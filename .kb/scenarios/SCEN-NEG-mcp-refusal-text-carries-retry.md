---
title: A value REQ-mcp-refusal-text-carries-retry forbids is refused or not produced
status: active
priority: should
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:38.471Z'
id: SCEN-NEG-mcp-refusal-text-carries-retry
type: scenario
---
An MCP refusal whose retry still needs a value from the caller has no resend line, or the text would offer a retry that is not one.