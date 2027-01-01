---
title: Ten or more null scores replace the frozen prior
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T17:21:45.376Z'
id: SCEN-search-confidence-own-null-scores-from-ten
type: scenario
expects: success
---
Given at least 10 null scores of the knowledge base, when an answer is labelled, then the statistics of those scores are used in place of the frozen prior.