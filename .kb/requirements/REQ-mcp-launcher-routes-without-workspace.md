---
title: A Kibi MCP launcher that starts without a workspace still lists Kibi's tools and runs each call in its workspaceRoot, or asks for one
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - mcp
  - launcher
  - routing
  - antigravity
origin:
  kind: human
  ref: Owner's approval on 2026-12-15 of the statement "When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot, or, when the call names none, refuse it with an answer that asks for workspaceRoot."
  approved_by: maintainer
  recorded_at: '2026-12-15T09:00:00.000Z'
semantic_text: When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot, or, when the call names none, refuse it with an answer that asks for workspaceRoot.
semantic_clauses:
  - When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot
  - when the call names none, refuse it with an answer that asks for workspaceRoot
rationale: 'A global plugin install starts its MCP launcher from the plugin directory, and a host that sends initialize without MCP roots left the launcher with no workspace, so it stayed silent and listed no tools: the agent saw no Kibi tools and fell back to the CLI. Every Kibi tool already takes workspaceRoot, so the launcher can list the tools and let each call name its workspace. Reason as the change states it (.changeset/launcher-routes-without-workspace.md).'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 55d2dbc063b06df095c6ed9b8048edcd8758c86826025bbd111f6aee4298fdc9
semantic_inventory:
  - claim_key: CLAIM-58631DF7A748F743
    claim_text: When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot
    role: condition
    status: modeled
    span:
      start: 0
      end: 236
  - claim_key: CLAIM-F987FDA3E42EAD25
    claim_text: when the call names none, refuse it with an answer that asks for workspaceRoot
    role: condition
    status: modeled
    span:
      start: 242
      end: 320
logic_claims:
  - CLAIM-58631DF7A748F743
  - CLAIM-F987FDA3E42EAD25
id: REQ-mcp-launcher-routes-without-workspace
type: req
approval_ref: Owner's approval on 2026-12-15 of the statement "When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot, or, when the call names none, refuse it with an answer that asks for workspaceRoot."
---
When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot, or, when the call names none, refuse it with an answer that asks for workspaceRoot.

## Context

A global plugin install starts its MCP launcher from the plugin directory, and a host that sends initialize without MCP roots left the launcher with no workspace, so it stayed silent and listed no tools: the agent saw no Kibi tools and fell back to the CLI. Every Kibi tool already takes workspaceRoot, so the launcher can list the tools and let each call name its workspace. Reason as the change states it (.changeset/launcher-routes-without-workspace.md).

## Source

> Owner's approval on 2026-12-15 of the statement "When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot, or, when the call names none, refuse it with an answer that asks for workspaceRoot."
