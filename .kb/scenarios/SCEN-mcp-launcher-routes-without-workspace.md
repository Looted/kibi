---
title: 'REQ-mcp-launcher-routes-without-workspace: happy path'
status: active
expects: success
priority: must
tags:
  - mcp
  - launcher
  - routing
origin:
  kind: agent
  recorded_at: '2026-12-15T09:10:00.000Z'
id: SCEN-mcp-launcher-routes-without-workspace
type: scenario
---
Given a client that sends no MCP roots (or roots that own no Kibi project, or never answers roots/list) and a launcher whose working directory is not a Kibi project, when the client lists tools, then the launcher lists Kibi's tools; when it calls a tool with workspaceRoot naming a directory inside a Kibi project, then the call runs in that project; a call that names none is refused with an answer that asks for workspaceRoot. packages/antigravity/tests/workspace-routing.test.ts and packages/mcp/tests/server/workspace-router-unattached.test.ts exercise it.
