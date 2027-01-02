---
title: The kb_search confidence band must be computed from fitted band parameters and the null scores of the searched knowledge base
status: closed
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T18:10:01.652Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
rationale: 'A best score means little alone: only against unrelated questions on the same knowledge base does it say whether a card stands out.'
semantic_text: The kb_search confidence band must be computed from fitted band parameters and the null scores of the searched knowledge base.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a33a7b820dd7dc57615b814a3135f7a73760be54aa1a90f0bc648bb2c88cc680
semantic_inventory:
  - claim_key: CLAIM-83E0D9F905A957A2
    claim_text: The kb_search confidence band must be computed from fitted band parameters and the null scores of the searched knowledge base
    role: normative
    status: modeled
    span:
      start: 0
      end: 125
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-83E0D9F905A957A2
id: REQ-kb-search-confidence-band-computed-fitted
type: req
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
required_evidence: tested
tags:
  - historical-status:superseded
---
The kb_search confidence band must be computed from fitted band parameters and the null scores of the searched knowledge base.

## Context

A best score means little alone: only against unrelated questions on the same knowledge base does it say whether a card stands out.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".