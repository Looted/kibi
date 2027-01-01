---
title: An unclear or disputed first stage has its leading cards reordered by model score
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:48.665Z'
  ref: 'Maintainer decision, 2027-01-01T16:07:56Z, on the question "Approve the four rule wordings for the search anchor and fusion fix?": "Approve all four".'
  approved_by: maintainer
id: SCEN-search-rerank-leading
type: scenario
---
Given a first stage that is unclear, or clear but disputed by the meaning ranking, with twenty cards, when the bundled reranker runs, then the ten leading ones are reordered by model score and the rest keep their order.