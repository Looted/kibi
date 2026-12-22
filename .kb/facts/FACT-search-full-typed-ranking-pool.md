---
title: Every Markdown entity of the type is in the ranking pool
status: active
fact_kind: property_value
subject_key: mcp.discovery
property_key: ranks_over_every_markdown_entity
operator: eq
value_type: bool
value_bool: true
tags:
  - search
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-22T21:30:04.696Z'
claim_key: CLAIM-0B237AAFED1CBE4D
claim_text: kb_search must keep every Markdown-backed entity of the requested type in the candidate pool it weighs query words over, and reuse stat-keyed token cache entries and memoized file hashes instead of rereading unchanged sources
id: FACT-search-full-typed-ranking-pool
type: fact
---
Typed search weighs query words over every Markdown entity of the requested type.
