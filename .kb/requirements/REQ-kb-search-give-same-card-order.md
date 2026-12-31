---
title: A search answers the same wherever the reranking model is scored
status: open
firmness: firm
origin:
  kind: human
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31 22:37Z, on the card "Approve the two rule wordings for the warm-scorer follow-up PR?": "Approve both".'
  recorded_at: '2026-12-31T22:39:11.557Z'
rationale: A search must not answer differently depending on which process happened to score it; the engine only saves loading the model again.
semantic_text: kb_search must give the same card order and confidence label whether the reranking model is scored by the engine already running for the workspace or by the searching process, and must score in the searching process when that engine does not score the batch.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7c4cd9af4d4ed1e199a5d735e9e6315b2cf370f2f7cad3cc3264427aa8a4c8e1
semantic_inventory:
  - claim_key: CLAIM-9FDE1E2D9234BB59
    claim_text: kb_search must give the same card order
    role: normative
    status: modeled
    span:
      start: 0
      end: 39
    subjects:
      - kibi.search_rerank.scorer
  - claim_key: CLAIM-C7AE8A9FA7CAAD6E
    claim_text: confidence label whether the reranking model is scored by the engine already running for the workspace or by the searching process, and must score in the searching process when that engine does not score the batch
    role: normative
    status: modeled
    span:
      start: 44
      end: 257
    subjects:
      - kibi.search_rerank.scorer
logic_claims:
  - CLAIM-9FDE1E2D9234BB59
  - CLAIM-C7AE8A9FA7CAAD6E
id: REQ-kb-search-give-same-card-order
type: req
required_evidence: tested
---
kb_search must give the same card order and confidence label whether the reranking model is scored by the engine already running for the workspace or by the searching process, and must score in the searching process when that engine does not score the batch.

## Context

Each CLI command would otherwise load the reranking model again, and a search must never fail, wait without end or change its answer because a helper process is missing, late or holds an older model.

## Source

> Maintainer decision, 2026-12-31 22:37Z, on the card "Approve the two rule wordings for the warm-scorer follow-up PR?": "Approve both".