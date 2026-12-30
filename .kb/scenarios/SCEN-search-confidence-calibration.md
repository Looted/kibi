---
title: An answer is labelled from the knowledge base's null scores
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T18:15:27.616Z'
id: SCEN-search-confidence-calibration
type: scenario
---
Given computed null scores and readable band parameters, when a search is answered, then its label comes from how far the best card stands above the null scores.