---
title: The reranking model and runtime are pinned, verified and fetched in the background
status: open
priority: must
tags:
  - search
  - retrieval
required_evidence: tested
rationale: Downloaded model and runtime files run inside the user's process, so they must be exactly the ones that were evaluated, and a search or a CI job must not wait for or surprise anyone with a download.
semantic_text: The search rerank plugin must download its model and runtime files in a background process from pinned versions and install a file only when its pinned digest matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ce3f1bc21a0410f1535aa5570cfb2ade135a1a5b188f700f7b6db95d8af55249
semantic_inventory:
  - claim_key: CLAIM-F20C12810F1C4B59
    claim_text: The search rerank plugin must download its model and runtime files in a background process from pinned versions
    role: normative
    status: modeled
    span:
      start: 0
      end: 111
    subjects:
      - kibi.search_rerank.model
  - claim_key: CLAIM-22F8FB5A7F89B35C
    claim_text: install a file only when its pinned digest matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off
    role: normative
    status: modeled
    span:
      start: 116
      end: 248
    subjects:
      - kibi.search_rerank.model
logic_claims:
  - CLAIM-F20C12810F1C4B59
  - CLAIM-22F8FB5A7F89B35C
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:35.599Z'
  ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
  approved_by: maintainer
id: REQ-search-rerank-model-pin
type: req
firmness: default
approved_by: maintainer
approval_ref: 'Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".'
semantic_clauses:
  - The search rerank plugin must download its model and runtime files in a background process from pinned versions
  - install a file only when its pinned digest matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off
---
The search rerank plugin must download its model and runtime files in a background process from pinned versions and install a file only when its pinned digest matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off.

## Context

Downloaded model and runtime files run inside the user's process, so they must be exactly the ones that were evaluated, and a search or a CI job must not wait for or surprise anyone with a download.

## Source

> Maintainer decision, 2026-12-30, on the card "Approve the search reranker rule wordings (now 7 blocks, 10 rules)?": "Approve all, rename third band".