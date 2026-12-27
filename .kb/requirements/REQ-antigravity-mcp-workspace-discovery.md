---
firmness: default
origin:
  approved_by: maintainer
  kind: agent
  recorded_at: '2026-11-23T06:15:17Z'
  ref: 'Maintainer decision, 2026-11-23, approving the Antigravity plugin requirements signoff: "All approved."'
priority: must
status: open
tags:
  - antigravity
  - plugin
  - mcp
title: kibi-antigravity MCP launcher discovers Kibi workspaces via roots/list or an explicit workspaceRoot
rationale: Global Antigravity Marketplace installs launch MCP servers from the plugin directory rather than the user's opened repository, so the launcher must resolve Kibi repositories dynamically. When it finds none it still lists Kibi's tools and routes each call (REQ-mcp-launcher-routes-without-workspace).
semantic_text: When the resolved workspace root owns .kb/manifest.json, the kibi-antigravity MCP launcher must proxy the project-local kibi-mcp server. When launched outside a Kibi workspace, the kibi-antigravity MCP launcher must discover an opted-in Kibi repository via MCP roots/list or an explicit workspaceRoot.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b70fae31eb58a4ec8981fbfef1e39f193782ec6c8bcb80f070d7a9c8f9a78190
semantic_inventory:
  - claim_key: CLAIM-11CBE1AF0B7F1C81
    claim_text: When the resolved workspace root owns .kb/manifest.json, the kibi-antigravity MCP launcher must proxy the project-local kibi-mcp server
    role: condition
    status: modeled
    span:
      start: 0
      end: 135
    subjects:
      - kibi.antigravity.kibi_plugin
  - claim_key: CLAIM-2E816637DF28AE4A
    claim_text: When launched outside a Kibi workspace, the kibi-antigravity MCP launcher must discover an opted-in Kibi repository via MCP roots/list or an explicit workspaceRoot
    role: condition
    status: modeled
    span:
      start: 137
      end: 300
logic_claims:
  - CLAIM-11CBE1AF0B7F1C81
  - CLAIM-2E816637DF28AE4A
id: REQ-antigravity-mcp-workspace-discovery
type: req
required_evidence: tested
---
When the resolved workspace root owns .kb/manifest.json, the kibi-antigravity MCP launcher must proxy the project-local kibi-mcp server. When launched outside a Kibi workspace, the kibi-antigravity MCP launcher must discover an opted-in Kibi repository via MCP roots/list or an explicit workspaceRoot.

## Context

Global Antigravity Marketplace installs launch MCP servers from the plugin directory rather than the user's opened repository, so the launcher must resolve Kibi repositories dynamically while staying silent in non-Kibi repositories.
