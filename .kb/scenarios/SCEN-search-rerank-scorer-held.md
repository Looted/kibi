---
title: A search scores with the model the engine keeps
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-31T19:54:10.782Z'
id: SCEN-search-rerank-scorer-held
type: scenario
---
Given an engine running for the workspace that keeps the reranking model, when kb_search reranks, then the engine scores the batch and the order and label are those the searching process would give.
