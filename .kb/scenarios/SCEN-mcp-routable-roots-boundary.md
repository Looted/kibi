---
title: A workspace-less Kibi MCP server runs a directory's own kibi-mcp only when the client's roots or KIBI_MCP_ROUTABLE_ROOTS hold it
status: active
expects: success
tags:
  - mcp
  - routing
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:21.693Z'
id: SCEN-mcp-routable-roots-boundary
type: scenario
---
Given a Kibi MCP server started without a workspace and a call naming a directory outside the client's MCP roots and KIBI_MCP_ROUTABLE_ROOTS, when the call is routed, the server's own kibi-mcp reads that directory and the directory's own project-local kibi-mcp is not started.