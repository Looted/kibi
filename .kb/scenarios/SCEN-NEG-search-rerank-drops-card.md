---
title: A reranker that drops a card is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:24.192Z'
id: SCEN-NEG-search-rerank-drops-card
type: scenario
---
Given a rerank provider whose order leaves out a candidate, when kb_search runs, then the order is rejected, a diagnostic names the provider and the search keeps its own order.