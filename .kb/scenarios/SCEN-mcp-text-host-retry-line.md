---
title: A text-only MCP host reads the corrected call in the error text
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:40:57.253Z'
id: SCEN-mcp-text-host-retry-line
type: scenario
---
Given a host that reads only text, when a call is refused with a retry that keeps what was sent, then the error text ends with the corrected call, marked for filling when it holds a placeholder; a lossy retry adds nothing.