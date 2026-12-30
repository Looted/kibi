---
title: An unclear first stage has its leading cards scored
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:48.665Z'
id: SCEN-search-rerank-leading
type: scenario
---
Given an unclear first stage of twenty cards, when the bundled reranker runs, then the model scores the ten leading ones.