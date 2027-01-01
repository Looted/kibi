---
title: A Kibi MCP server started without a workspace must start a directory's own project-local kibi-mcp only when the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold that directory; any other directory is read by this server's own kibi-mcp
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:18.447Z'
rationale: A workspace-less server routed every call, so a directory the person never opened (a download, a clone) ran its own kibi-mcp as soon as an agent was told to pass its path.
semantic_text: A Kibi MCP server started without a workspace must start a directory's own project-local kibi-mcp only when the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold that directory; any other directory is read by this server's own kibi-mcp.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f4f2a6e20e7a87f3917dc8dc9232b9ac75095f74a5e2c4f4ed2a3eb061ce1353
semantic_inventory:
  - claim_key: CLAIM-AFCE7CC92EED125C
    claim_text: A Kibi MCP server started without a workspace must start a directory's own project-local kibi-mcp only when the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold that directory
    role: normative
    status: modeled
    span:
      start: 0
      end: 177
    subjects:
      - kibi.mcp_launcher.routable_roots
  - claim_key: CLAIM-9B1EE460C861CE45
    claim_text: any other directory is read by this server's own kibi-mcp
    role: descriptive
    status: modeled
    span:
      start: 179
      end: 236
logic_claims:
  - CLAIM-AFCE7CC92EED125C
  - CLAIM-9B1EE460C861CE45
id: REQ-kibi-mcp-server-started-without-workspace
type: req
required_evidence: tested
---
A Kibi MCP server started without a workspace must start a directory's own project-local kibi-mcp only when the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold that directory; any other directory is read by this server's own kibi-mcp.

## Context

A workspace-less server routed every call, so a directory the person never opened (a download, a clone) ran its own kibi-mcp as soon as an agent was told to pass its path.
