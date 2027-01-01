---
title: No second download starts while one runs or just failed
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:33.476Z'
id: SCEN-NEG-search-rerank-download-once
type: scenario
---
Given a held download lock or a failure under six hours old, when a search runs, then no download starts.