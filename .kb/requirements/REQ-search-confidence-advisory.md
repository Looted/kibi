---
title: A search confidence label is advisory
status: open
priority: must
tags:
  - search
  - retrieval
required_evidence: tested
rationale: The label is a statistical estimate; hiding a governing rule because the estimate was wrong would be worse than showing a weak card.
semantic_text: A kb_search confidence label must not hide or drop any result.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 416bd98e8d890f993ad55d920a728d837b44f78f9b69a28f804873754cb1d9f6
semantic_inventory:
  - claim_key: CLAIM-FE92F0D69E64FDB4
    claim_text: A kb_search confidence label must not hide or drop any result
    role: normative
    status: modeled
    span:
      start: 0
      end: 61
    subjects:
      - kibi.search.confidence_label
logic_claims:
  - CLAIM-FE92F0D69E64FDB4
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:39.380Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
id: REQ-search-confidence-advisory
type: req
firmness: default
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
---
A kb_search confidence label must not hide or drop any result.

## Context

The label is a statistical estimate; hiding a governing rule because the estimate was wrong would be worse than showing a weak card.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".