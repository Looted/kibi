---
title: VS Code warns of a missing MCP server from the provider's resolver
status: active
fact_kind: property_value
subject_key: kibi.vscode.mcp_provider
property_key: missing_server_warning_source
operator: eq
value_type: string
value_string: provider_resolver
text_ref: REQ-vscode-mcp-missing-server-warning
claim_key: CLAIM-B67914BD3196F802
claim_text: When kibi.mcp.serverPath is unset, the VS Code extension must warn at activation that no Kibi MCP server was found only when the resolver its MCP provider uses finds no server command
origin:
  kind: agent
  recorded_at: '2026-12-24T01:35:03.207Z'
id: FACT-vscode-mcp-missing-server-warning
type: fact
---
validateMcpServerPath and provideMcpServerDefinitions both call resolveKibiMcpServerCommand.
