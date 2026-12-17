---
title: kb_upsert with plannedFacts must write each planned fact's document together with the fact
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:09.514Z'
rationale: A batch written from the entries kb_model returned lost the definition of each subject fact, so the check that wants a definition failed right after the write.
semantic_text: kb_upsert with plannedFacts must write each planned fact's document together with the fact.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 913d8e96c77b601bcb7a1260722bfeef4a56772ef290e0906c395a6636485ebd
semantic_inventory:
  - claim_key: CLAIM-522FF7DEA473FC5A
    claim_text: kb_upsert with plannedFacts must write each planned fact's document together with the fact
    role: normative
    status: modeled
    span:
      start: 0
      end: 90
logic_claims:
  - CLAIM-522FF7DEA473FC5A
id: REQ-kb-upsert-plannedfacts-write-each-planned
type: req
semantic_clauses:
  - kb_upsert with plannedFacts must write each planned fact's document together with the fact.
required_evidence: tested
---
kb_upsert with plannedFacts must write each planned fact's document together with the fact.

## Context

A batch written from the entries kb_model returned lost the definition of each subject fact, so the check that wants a definition failed right after the write.
