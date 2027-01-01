---
title: The first search downloads the pinned model and runtime in the background
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:25.781Z'
id: SCEN-search-rerank-model-download
type: scenario
expects: success
---
Given no model or runtime in the cache, when a search runs outside CI and test runs, then a background process downloads the pinned versions and the search answers without waiting for them.