---
title: MCP must detect when the attached branch KB snapshot has been replaced externall
status: active
tags:
  - strict-lane
fact_kind: property_value
subject_key: kibi.mcp.branch_attachment
property_key: detects_external_replacement
operator: eq
value_type: bool
value_bool: true
polarity: require
canonical_key: req.req_mcp_kb_freshness.detects_external_replacement.eq.true
claim_key: CLAIM-6227CA584850B7C2
claim_text: MCP must detect when the attached branch KB snapshot has been replaced externally while the MCP session continues running
id: FACT-PROP-REQ-MCP-KB-FRESHNESS-N01
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
