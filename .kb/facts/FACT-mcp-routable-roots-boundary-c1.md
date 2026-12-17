---
title: No directory outside the client's MCP roots and KIBI_MCP_ROUTABLE_ROOTS starts its own project-local kibi-mcp
status: active
fact_kind: property_value
subject_key: kibi.mcp_launcher.routable_roots
property_key: unrouted_directories_starting_own_kibi_mcp
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:11.567Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kibi-mcp-server-started-without-workspace
claim_key: CLAIM-AFCE7CC92EED125C
claim_text: A Kibi MCP server started without a workspace must start a directory's own project-local kibi-mcp only when the client's MCP roots or KIBI_MCP_ROUTABLE_ROOTS hold that directory
id: FACT-mcp-routable-roots-boundary-c1
type: fact
---
