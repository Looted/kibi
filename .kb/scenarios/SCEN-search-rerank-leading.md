---
title: An unclear first stage has its leading cards reordered by model score
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:48.665Z'
id: SCEN-search-rerank-leading
type: scenario
---
Given an unclear first stage of twenty cards, when the bundled reranker runs, then the ten leading ones are reordered by model score and the rest keep their order.