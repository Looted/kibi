---
title: A search rerank provider must be consulted only as the bundled plugin or a valid provider the project configured for kb_search
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T18:12:15.025Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
rationale: Reranking is on by default, yet a project must be able to replace or decline it, and an invalid provider must not run.
semantic_text: A search rerank provider must be consulted only as the bundled plugin or a valid provider the project configured for kb_search.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7edd66900b096f08ed1551245550f268c25c24b21e3f8e88571f83cc09a9a83c
semantic_inventory:
  - claim_key: CLAIM-80CC4EA7C1C2B043
    claim_text: A search rerank provider must be consulted only as the bundled plugin or a valid provider the project configured for kb_search
    role: normative
    status: modeled
    span:
      start: 0
      end: 126
    subjects:
      - kibi.search.rerank
logic_claims:
  - CLAIM-80CC4EA7C1C2B043
id: REQ-search-rerank-provider-consulted-only-bundled
type: req
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
required_evidence: tested
---
A search rerank provider must be consulted only as the bundled plugin or a valid provider the project configured for kb_search.

## Context

Reranking is on by default, yet a project must be able to replace or decline it, and an invalid provider must not run.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".