---
title: A clear and undisputed first stage is not reordered
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:50.709Z'
  ref: 'Maintainer decision, 2027-01-01T16:07:56Z, on the question "Approve the four rule wordings for the search anchor and fusion fix?": "Approve all four".'
  approved_by: maintainer
id: SCEN-NEG-search-rerank-leading
type: scenario
---
Given a clear first stage that the meaning ranking does not dispute, when the bundled reranker runs, then no card is reordered by model score, with or without a confidence label.