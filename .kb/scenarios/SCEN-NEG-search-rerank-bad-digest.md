---
title: A download with the wrong digest is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:27.247Z'
id: SCEN-NEG-search-rerank-bad-digest
type: scenario
---
Given a downloaded file whose SHA-256 differs from the pinned one, when the download finishes, then the file is not installed and the search keeps its own order.