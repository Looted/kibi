---
title: A text-only MCP host is given a lossy retry as the corrected call
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:57:37.403Z'
id: SCEN-NEG-mcp-text-host-retry-line
type: scenario
---
Given a refused call whose retry leaves out a sent value, when a text-only MCP host reads the error text, then no corrected call is added to it.