---
title: A clear first stage is not rescored
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:50.709Z'
id: SCEN-NEG-search-rerank-leading
type: scenario
---
Given a clear first stage, when the bundled reranker runs, then the model is not asked and the order is kept.