---
title: The search rerank plugin must start no new download while one runs or for six hours after one failed
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T18:13:09.064Z'
rationale: Every search would otherwise start another large download in the background, on an offline machine too.
semantic_text: The search rerank plugin must start no new download while one runs or for six hours after one failed.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c2811cd37f0e03936813d2c9810c3fd7803696e8f885248bf8c456fc2eddb25a
semantic_inventory:
  - claim_key: CLAIM-88DF85538D761E94
    claim_text: The search rerank plugin must start no new download while one runs or for six hours after one failed
    role: normative
    status: modeled
    span:
      start: 0
      end: 100
    subjects:
      - kibi.search_rerank.model
logic_claims:
  - CLAIM-88DF85538D761E94
id: REQ-search-rerank-plugin-start-no-new
type: req
---
The search rerank plugin must start no new download while one runs or for six hours after one failed.

## Context

Every search would otherwise start another large download in the background, on an offline machine too.
