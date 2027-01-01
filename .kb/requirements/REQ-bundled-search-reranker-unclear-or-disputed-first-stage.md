---
title: The bundled search reranker must reorder by model score only the leading cards of a first stage that is unclear or that the meaning ranking disputes
status: open
firmness: default
required_evidence: tested
origin:
  kind: agent
  recorded_at: '2027-01-01T10:25:23.239Z'
  ref: 'Maintainer decision, 2027-01-01T16:07:56Z, on the question "Approve the four rule wordings for the search anchor and fusion fix?": "Approve all four".'
  approved_by: maintainer
tags: []
rationale: Word matches can lead clearly while the decision closest in meaning sits outside the first three cards, so the model reads that answer too; chosen on held-out data, not yet approved by the maintainer. A first stage that is already clear gains nothing from a second opinion on its order, and reordering it risks moving a right answer; the confidence label may still score it.
semantic_text: The bundled search reranker must reorder by model score only the leading cards of a first stage that is unclear or that the meaning ranking disputes.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 27a056708265c9aa73fda212e3ea87a1c66ca712d55293edb50cc48e57bd8fef
semantic_inventory:
  - claim_key: CLAIM-7316582AE694E0CC
    claim_text: The bundled search reranker must reorder by model score only the leading cards of a first stage that is unclear or that the meaning ranking disputes
    role: normative
    status: modeled
    span:
      start: 0
      end: 148
    subjects:
      - kibi.search.rerank
logic_claims:
  - CLAIM-7316582AE694E0CC
id: REQ-bundled-search-reranker-unclear-or-disputed-first-stage
type: req
---
The bundled search reranker must reorder by model score only the leading cards of a first stage that is unclear or that the meaning ranking disputes.

## Why this changed

Word matches can lead clearly while the decision closest in meaning sits outside the first three cards, so the model reads that answer too; chosen on held-out data, not yet approved by the maintainer. A first stage that is already clear gains nothing from a second opinion on its order, and reordering it risks moving a right answer; the confidence label may still score it.

## Context

Word matches can lead clearly while the decision closest in meaning sits outside the first three cards, so the model reads that answer too; chosen on held-out data, not yet approved by the maintainer. A first stage that is already clear gains nothing from a second opinion on its order, and reordering it risks moving a right answer; the confidence label may still score it.
