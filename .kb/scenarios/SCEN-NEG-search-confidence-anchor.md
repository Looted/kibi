---
title: A missing code link never lowers the label
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-31T10:47:13.815Z'
id: SCEN-NEG-search-confidence-anchor
type: scenario
---
Given a search that names a file no requirement is implemented in, when the search is answered, then the label is what it would be without the file.