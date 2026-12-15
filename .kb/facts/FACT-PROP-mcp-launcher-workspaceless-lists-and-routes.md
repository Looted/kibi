---
title: Workspace-less sessions whose tools are not listed or whose named-workspace call is not run there
status: active
fact_kind: property_value
subject_key: kibi.mcp_launcher.workspaceless_session
property_key: listing_or_named_run_failures
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-15T09:05:00.000Z'
claim_key: CLAIM-58631DF7A748F743
claim_text: When the Kibi MCP launcher starts without a workspace (the client sends no MCP roots and its working directory is not a Kibi project), it must still list Kibi's tools and run each call in the workspace named by that call's workspaceRoot
text_ref: REQ-mcp-launcher-routes-without-workspace
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-mcp-launcher-routes-without-workspace
id: FACT-PROP-mcp-launcher-workspaceless-lists-and-routes
type: fact
---
