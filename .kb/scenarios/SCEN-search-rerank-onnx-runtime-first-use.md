---
title: The first search fetches the ONNX runtime into the cache
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:07:37.814Z'
id: SCEN-search-rerank-onnx-runtime-first-use
type: scenario
---
Given an install of Kibi with no ONNX runtime in the cache, when a search runs outside CI and test runs, then a background process fetches, verifies and installs the runtime and the search answers without waiting for it.