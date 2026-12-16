---
title: kb_upsert with plannedFacts must write every fact and the payload, or write nothing when it…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-16T13:28:21.036Z'
rationale: A batch that failed halfway left some facts written and the requirement that rests on them missing, so the next call met a half-written graph.
semantic_text: kb_upsert with plannedFacts must write every fact and the payload, or write nothing when it refuses the batch.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c83645c30a1d77b7e118e2ada17a9aef5902d259c279bcb5ec35b51bd78a053b
semantic_inventory:
  - claim_key: CLAIM-74B2469B4E1D2CA1
    claim_text: kb_upsert with plannedFacts must write every fact and the payload, or write nothing when it refuses the batch
    role: normative
    status: modeled
    span:
      start: 0
      end: 109
logic_claims:
  - CLAIM-74B2469B4E1D2CA1
id: REQ-kb-upsert-plannedfacts-write-every-fact
type: req
required_evidence: tested
---
kb_upsert with plannedFacts must write every fact and the payload, or write nothing when it refuses the batch.

## Context

A batch that failed halfway left some facts written and the requirement that rests on them missing, so the next call met a half-written graph.
