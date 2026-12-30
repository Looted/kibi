---
title: The reranking model is pinned, verified and fetched in the background
status: open
priority: must
tags:
  - search
  - retrieval
required_evidence: tested
rationale: Downloaded model files run inside the user's process, so they must be exactly the ones that were evaluated, and a search or a CI job must not wait for or surprise anyone with a download.
semantic_text: The search rerank plugin must download its model files in a background process from one pinned revision and install a file only when its SHA-256 matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f44c4b309d1271076bef90a8676644db1714c6bc9873b8a2fd83dea3166606de
semantic_inventory:
  - claim_key: CLAIM-767B2A632CC0EABE
    claim_text: The search rerank plugin must download its model files in a background process from one pinned revision
    role: normative
    status: missing
    span:
      start: 0
      end: 103
    subjects:
      - kibi.search_rerank.model
  - claim_key: CLAIM-81D1777002AEE3D4
    claim_text: install a file only when its SHA-256 matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off
    role: normative
    status: missing
    span:
      start: 108
      end: 234
    subjects:
      - kibi.search_rerank.model
logic_claims:
  - CLAIM-767B2A632CC0EABE
  - CLAIM-81D1777002AEE3D4
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:35.599Z'
id: REQ-search-rerank-model-pin
type: req
---
The search rerank plugin must download its model files in a background process from one pinned revision and install a file only when its SHA-256 matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off.

## Context

Downloaded model files run inside the user's process, so they must be exactly the ones that were evaluated, and a search or a CI job must not wait for or surprise anyone with a download.
