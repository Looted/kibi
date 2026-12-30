---
title: A search reranker only reorders cards
status: open
priority: must
tags:
  - search
  - retrieval
required_evidence: tested
rationale: A second-stage model is there to order what the search already found; a search must never lose a result or depend on a download to answer.
semantic_text: A search rerank provider must not add or drop a decision card, and kb_search must keep its own order when no meaning ranking was fused or the provider is unavailable or fails.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7e040d36bbd70f6a0143aa0c361beb58d78c9759bc7ccafd1f514d950056e235
semantic_inventory:
  - claim_key: CLAIM-1D6494D9C3AA1055
    claim_text: A search rerank provider must not add or drop a decision card
    role: normative
    status: modeled
    span:
      start: 0
      end: 61
    subjects:
      - kibi.search.rerank
  - claim_key: CLAIM-209874CABC3347DA
    claim_text: kb_search must keep its own order when no meaning ranking was fused or the provider is unavailable or fails
    role: normative
    status: modeled
    span:
      start: 67
      end: 174
    subjects:
      - kibi.search.rerank
logic_claims:
  - CLAIM-1D6494D9C3AA1055
  - CLAIM-209874CABC3347DA
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:31.566Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
id: REQ-search-rerank-order-only
type: req
firmness: default
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
---
A search rerank provider must not add or drop a decision card, and kb_search must keep its own order when no meaning ranking was fused or the provider is unavailable or fails.

## Context

A second-stage model is there to order what the search already found; a search must never lose a result or depend on a download to answer.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".