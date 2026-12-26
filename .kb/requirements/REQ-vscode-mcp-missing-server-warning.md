---
title: VS Code warns of a missing MCP server only when its provider finds none
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-24, on the new rule for the VS Code warning: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-24T08:07:07.136Z'
semantic_text: When kibi.mcp.serverPath is unset, the VS Code extension must warn at activation that no Kibi MCP server was found only when the resolver its MCP provider uses finds no server command.
rationale: A warning that contradicts the server the provider then registers sends people to fix a setting that is not broken.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2afb78270d2b1b6765f1078c7e6346ed9c8ea938bb045b6b639736645bbe6837
semantic_inventory:
  - claim_key: CLAIM-B67914BD3196F802
    claim_text: When kibi.mcp.serverPath is unset, the VS Code extension must warn at activation that no Kibi MCP server was found only when the resolver its MCP provider uses finds no server command
    role: condition
    status: modeled
    span:
      start: 0
      end: 183
    subjects:
      - kibi.vscode.mcp_provider
logic_claims:
  - CLAIM-B67914BD3196F802
id: REQ-vscode-mcp-missing-server-warning
type: req
approved_by: maintainer
required_evidence: tested
---
When kibi.mcp.serverPath is unset, the VS Code extension must warn at activation that no Kibi MCP server was found only when the resolver its MCP provider uses finds no server command.

## Context

A warning that contradicts the server the provider then registers sends people to fix a setting that is not broken.
