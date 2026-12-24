---
title: VS Code rejects a missing-server warning the provider's resolver contradicts
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-24T08:10:03.593Z'
id: SCEN-vscode-mcp-missing-server-warning-reject
type: scenario
---
Given kibi.mcp.serverPath is unset and an activation check that looks for the server itself instead of asking the provider's resolver, when it warns about a source checkout whose server the provider would register, that warning is rejected.
