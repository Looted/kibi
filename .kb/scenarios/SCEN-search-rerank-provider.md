---
title: kb_search consults the bundled reranker by default
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:11.174Z'
id: SCEN-search-rerank-provider
type: scenario
---
Given a project that configures no searchRerank provider and declines none, when kb_search runs, then the bundled plugin is consulted.