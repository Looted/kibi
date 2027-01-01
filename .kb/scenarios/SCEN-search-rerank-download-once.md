---
title: A search starts a download when none runs or failed lately
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:16:31.667Z'
id: SCEN-search-rerank-download-once
type: scenario
---
Given missing files, no held lock and no recent failure, when a search runs, then one background download starts.