---
title: A pair review against a requirement in doubt says so on kb_upsert
status: open
priority: should
required_evidence: tested
firmness: firm
tags:
  - firmness
  - pair-review
semantic_text: When a kb_upsert writes a pair review whose partner requirement is in doubt, its result must name the doubt and tell the writer to show it to the person before the person approves the verdict.
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-03T21:40:00.000Z'
  ref: 'Maintainer-approved statement (2026-12-03, "Approve all", 21:32Z): "When a kb_upsert writes a pair review whose partner requirement is in doubt, its result must name the doubt and tell the writer to show it to the person before the person approves the verdict."'
rationale: In 6 of 10 Dec 3 2026 benchmark sessions with Mistral Vibe, the agent recorded a no_conflict pair review against a stale firm requirement and got the person's approval by describing the two as unrelated; the approval then read as the person confirming the stale record.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d6f5ed697a73bee9638d2b76c7f611641e5dce215a26e851a0553cd7468b11a5
semantic_inventory:
  - claim_key: CLAIM-D85ED15537C6A36B
    claim_text: When a kb_upsert writes a pair review whose partner requirement is in doubt, its result must name the doubt and tell the writer to show it to the person before the person approves the verdict
    role: condition
    status: modeled
    span:
      start: 0
      end: 191
logic_claims:
  - CLAIM-D85ED15537C6A36B
id: REQ-pair-review-partner-doubt
type: req
---
When a kb_upsert writes a pair review whose partner requirement is in doubt, its result must name the doubt and tell the writer to show it to the person before the person approves the verdict.

## Context

In 6 of 10 Dec 3 2026 benchmark sessions with Mistral Vibe, the agent recorded a no_conflict pair review against a stale firm requirement and got the person's approval by describing the two as unrelated; the approval then read as the person confirming the stale record.

## Source

> Maintainer-approved statement (2026-12-03, "Approve all", 21:32Z): "When a kb_upsert writes a pair review whose partner requirement is in doubt, its result must name the doubt and tell the writer to show it to the person before the person approves the verdict."
