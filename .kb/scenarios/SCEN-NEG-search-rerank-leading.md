---
title: A clear and undisputed first stage is not reordered
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:50.709Z'
id: SCEN-NEG-search-rerank-leading
type: scenario
---
Given a clear first stage that the meaning ranking does not dispute, when the bundled reranker runs, then no card is reordered by model score, with or without a confidence label.