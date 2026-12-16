---
title: The default Kibi MCP tool list holds 20 tools, kb_supersede among them.
status: active
priority: must
expects: success
tags:
  - mcp
origin:
  kind: agent
  recorded_at: '2026-12-16T17:24:02.338Z'
id: SCEN-kibi-mcp-tool-catalog-v2-lists-twenty
type: scenario
---
Given a Kibi MCP server started with the full profile and no optional tools, when a client lists tools, then it sees 20 tools and kb_supersede is one of them.