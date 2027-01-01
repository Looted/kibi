---
title: A ready reranker reorders the leading decision cards
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:22.690Z'
id: SCEN-search-rerank-reorders
type: scenario
expects: success
---
Given a search whose meaning ranking was fused and a ready reranker, when kb_search runs, then the leading cards follow the reranker's order and no card is added or dropped.