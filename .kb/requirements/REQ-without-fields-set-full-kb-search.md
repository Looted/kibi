---
title: Without fields set to full, kb_search summary answers must omit empty lists, default-valued…
status: open
firmness: firm
origin:
  approved_by: maintainer
  kind: human
  recorded_at: '2026-12-05T10:11:21Z'
  ref: 'Maintainer signoff approval, 2026-12-05: "Approved." (on Option A — Compact JSON cuts across executeDecisionSearch, buildSearchAnswer, hints, and withAgentVisibleText)'
rationale: 'Issue #891 measured kb_search payloads at ~3.7x a plain tracker search; cutting redundant/default JSON fields and double-summaries reduces context cost by ~32-40% without losing recall on cards 2-5.'
semantic_text: Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9e5623530823662f7aa407a8c3a5ddc91bbbe2f0cd1cf6aea29c045c665e2d77
semantic_inventory:
  - claim_key: CLAIM-3050D534AB656189
    claim_text: Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings
    role: normative
    status: modeled
    span:
      start: 0
      end: 287
    subjects:
      - kibi.search.result_detail
logic_claims:
  - CLAIM-3050D534AB656189
id: REQ-without-fields-set-full-kb-search
type: req
---
Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings.

## Context

Issue #891 measured kb_search payloads at ~3.7x a plain tracker search; cutting redundant/default JSON fields and double-summaries reduces context cost by ~32-40% without losing recall on cards 2-5.

## Source

> Maintainer signoff approval, 2026-12-05: "Approved." (on Option A — Compact JSON cuts across executeDecisionSearch, buildSearchAnswer, hints, and withAgentVisibleText)
