---
title: Search and query show the reasons of the requirements a current one replaced
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - search
  - reason
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-15: "Approve all three". Statement: "When kb_search or kb_query shows a current requirement that supersedes or amends others, the result must also show the reasons of those earlier records that still apply, and must say ''reason not recorded'' for a requirement without one."'
  approved_by: maintainer
  recorded_at: '2026-12-15T18:19:28.307Z'
rationale: A later session reads only the current requirement, so a reason recorded on a closed or superseded record is invisible unless the result that shows the current one also shows it; an answer silent about a missing reason lets the agent invent one.
semantic_text: When kb_search or kb_query shows a current requirement that supersedes or amends others, the result must also show the reasons of those earlier records that still apply, and must say 'reason not recorded' for a requirement without one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2146b6bced29f8381cc1060f078389b5019363c8c8eb3a05e37f877cbb398e0c
semantic_inventory:
  - claim_key: CLAIM-50608E7FEE7FBBBE
    claim_text: When kb_search or kb_query shows a current requirement that supersedes or amends others, the result must also show the reasons of those earlier records that still apply, and must say 'reason not recorded' for a requirement without one
    role: condition
    status: modeled
    span:
      start: 0
      end: 234
    subjects:
      - kibi.requirement.reason
logic_claims:
  - CLAIM-50608E7FEE7FBBBE
id: REQ-search-shows-earlier-reasons
type: req
---
When kb_search or kb_query shows a current requirement that supersedes or amends others, the result must also show the reasons of those earlier records that still apply, and must say 'reason not recorded' for a requirement without one.

## Context

A later session reads only the current requirement, so a reason recorded on a closed or superseded record is invisible unless the result that shows the current one also shows it; an answer silent about a missing reason lets the agent invent one.

## Source

> Statement approved as written on 2026-12-15: "Approve all three". Statement: "When kb_search or kb_query shows a current requirement that supersedes or amends others, the result must also show the reasons of those earlier records that still apply, and must say 'reason not recorded' for a requirement without one."
