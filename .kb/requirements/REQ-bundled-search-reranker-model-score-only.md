---
title: The bundled search reranker must reorder by model score only the leading cards of an unclear first stage
status: closed
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-30, on the card "Should the confidence label still score clear searches, or should the rule win?": "Reword the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-30T20:45:20.247Z'
rationale: A first stage that is already clear gains nothing from a second opinion on its order, and reordering it risks moving a right answer; the confidence label may still score it.
semantic_text: The bundled search reranker must reorder by model score only the leading cards of an unclear first stage.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a01b4d404f6285c3b8b367816993b109023cc5c899d86d13b5548b2822e3b129
semantic_inventory:
  - claim_key: CLAIM-8FF795363E073992
    claim_text: The bundled search reranker must reorder by model score only the leading cards of an unclear first stage
    role: normative
    status: modeled
    span:
      start: 0
      end: 104
    subjects:
      - kibi.search.rerank
logic_claims:
  - CLAIM-8FF795363E073992
id: REQ-bundled-search-reranker-model-score-only
type: req
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Should the confidence label still score clear searches, or should the rule win?": "Reword the rule".'
required_evidence: tested
tags:
  - historical-status:superseded
---
The bundled search reranker must reorder by model score only the leading cards of an unclear first stage.

## Context

A first stage that is already clear gains nothing from a second opinion on its order, and reordering it risks moving a right answer; the confidence label may still score it.

## Source

> Maintainer decision, 2026-12-30, on the card "Should the confidence label still score clear searches, or should the rule win?": "Reword the rule".