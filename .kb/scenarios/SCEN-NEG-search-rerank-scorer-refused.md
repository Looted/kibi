---
title: An engine that cannot score does not change the search
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-31T19:54:12.535Z'
id: SCEN-NEG-search-rerank-scorer-refused
type: scenario
---
Given an engine that is absent, late, broken or holds another version, when kb_search reranks, then its answer is refused or not waited for, and the searching process scores the batch itself.
