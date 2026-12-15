---
title: A workspace-less session that lists no Kibi tools
status: active
fact_kind: property_value
subject_key: kibi.mcp_launcher.workspaceless_session
property_key: listing_or_named_run_failures
operator: eq
value_type: int
value_int: 1
origin:
  kind: agent
  recorded_at: '2026-12-15T09:05:00.000Z'
tags:
  - negative-path
id: FACT-NEG-mcp-launcher-workspaceless-lists-nothing
type: fact
---
The launcher finds no workspace and stays silent: tools/list is empty, so the agent sees no Kibi tools, or a call that names a workspace is not run in it.
