---
title: A workspace hears the plugin offer at session start at most once for each Kibi release
status: active
fact_kind: property_value
subject_key: kibi.plugin_offer.upgraded_project
property_key: session_start_offers_per_workspace_and_release
operator: lte
value_type: int
value_int: 1
claim_key: CLAIM-7D3C9F7CFFAEA191
claim_text: The session-start context of every Kibi host and the Kibi MCP server's initialize instructions shall carry that offer at most once per workspace for each Kibi release
origin:
  kind: agent
  recorded_at: '2026-12-25T01:30:43.253Z'
id: FACT-kibi-plugin-offer-per-release-count
type: fact
---
