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
Given a search that names a file, when the named file's links are not read, a linked leading card does not raise the label, or a file no requirement is implemented in lowers it, then that behaviour is rejected.