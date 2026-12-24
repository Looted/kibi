---
title: VS Code activation warns of a missing MCP server only when none resolves
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-24T08:10:01.896Z'
id: SCEN-vscode-mcp-missing-server-warning
type: scenario
---
Given kibi.mcp.serverPath is unset, when the Kibi extension activates in a source checkout whose only server is packages/mcp/bin/kibi-mcp, it shows no missing-server warning; when it activates in a workspace where the provider's resolver finds no server command, it warns that no Kibi MCP server was found.
