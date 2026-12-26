---
title: No Markdown entity of the requested type is left out of the ranking pool
status: active
fact_kind: property_value
subject_key: kibi.mcp.discovery
property_key: markdown_entities_left_out_of_ranking_pool
operator: eq
value_type: int
value_int: 0
tags:
  - search
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-22T21:59:48.277Z'
claim_key: CLAIM-0B237AAFED1CBE4D
claim_text: kb_search must keep every Markdown-backed entity of the requested type in the candidate pool it weighs query words over, and reuse stat-keyed token cache entries and memoized file hashes instead of rereading unchanged sources
id: FACT-search-ranking-pool-left-out-none
type: fact
---
Typed search leaves no Markdown entity of the requested type out of the pool it weighs query words over.
