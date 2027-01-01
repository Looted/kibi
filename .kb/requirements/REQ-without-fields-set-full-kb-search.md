---
title: Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate other than one line on answering why from the recorded why, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings
status: open
firmness: firm
origin:
  kind: human
  approved_by: maintainer
  recorded_at: '2026-12-08T12:40:54Z'
  ref: 'Maintainer decision, 2026-12-08: "Restore a one-line version" (summary notes keep one line: answer why from why, say when none is recorded, links are not proof). Earlier signoff, 2026-12-05: "Approved." (on Option A — Compact JSON cuts across executeDecisionSearch, buildSearchAnswer, hints, and withAgentVisibleText)'
rationale: 'Issue #891 measured kb_search payloads at ~3.7x a plain tracker search; cutting redundant/default JSON fields and double-summaries reduces context cost by ~32-40% without losing recall on cards 2-5. The one line on answering why stays because it is the only per-result reminder not to invent reasons for hosts that use the CLI and never see the tool description.'
semantic_text: Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate other than one line on answering why from the recorded why, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: be27ebbc2b6e641c2df357ecaf86dee51739cfdc28fc7d799e4fec770ef392bd
semantic_inventory:
  - claim_key: CLAIM-298754E4C13602DD
    claim_text: Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate other than one line on answering why from the recorded why, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings
    role: normative
    status: modeled
    span:
      start: 0
      end: 346
    subjects:
      - kibi.search.result_detail
logic_claims:
  - CLAIM-298754E4C13602DD
id: REQ-without-fields-set-full-kb-search
type: req
---
Without fields set to full, kb_search summary answers must omit empty lists, default-valued fields, fact titles when a claim is present, static answer.note boilerplate other than one line on answering why from the recorded why, redundant fused hints, and trailing MCP text summaries while preserving all five ranked cards and situational warnings.

## Context

Issue #891 measured kb_search payloads at ~3.7x a plain tracker search; cutting redundant/default JSON fields and double-summaries reduces context cost by ~32-40% without losing recall on cards 2-5. The one line on answering why stays because it is the only per-result reminder not to invent reasons for hosts that use the CLI and never see the tool description.

## Source

> Maintainer decision, 2026-12-08: "Restore a one-line version" (summary notes keep one line: answer why from why, say when none is recorded, links are not proof). Earlier signoff, 2026-12-05: "Approved." (on Option A — Compact JSON cuts across executeDecisionSearch, buildSearchAnswer, hints, and withAgentVisibleText)
