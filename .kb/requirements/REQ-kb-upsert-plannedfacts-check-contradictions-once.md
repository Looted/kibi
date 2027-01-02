---
title: kb_upsert with plannedFacts must check contradictions once over every fact and the payload together, before it writes any of them
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-16T16:32Z: asked "Approve the 8 new batch and supersede requirements, plus the operation count rising to 28?", answered "Approve all as written"'
  approved_by: Piotr Franczyk
  recorded_at: '2026-12-16T16:33:42.964Z'
rationale: Checking each item alone lets two items that contradict each other pass; kb_apply_plan already checks once after all steps are staged, so a batch upsert must too.
semantic_text: kb_upsert with plannedFacts must check contradictions once over every fact and the payload together, before it writes any of them.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3ff8c1eb49a66263e063fdfbd97a4882073bf19d2c6d14d79c2d9d2da0c885db
semantic_inventory:
  - claim_key: CLAIM-902FBB31B365010A
    claim_text: kb_upsert with plannedFacts must check contradictions once over every fact and the payload together, before it writes any of them
    role: normative
    status: modeled
    span:
      start: 0
      end: 129
logic_claims:
  - CLAIM-902FBB31B365010A
id: REQ-kb-upsert-plannedfacts-check-contradictions-once
type: req
required_evidence: tested
---
kb_upsert with plannedFacts must check contradictions once over every fact and the payload together, before it writes any of them.

## Context

Checking each item alone lets two items that contradict each other pass; kb_apply_plan already checks once after all steps are staged, so a batch upsert must too.
