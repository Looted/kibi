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
Given readable band parameters, when a search is answered, then its label comes from how far the best card stands above the knowledge base's null scores, or above the frozen prior while fewer than ten of those scores exist, and above the lower-ranked cards.