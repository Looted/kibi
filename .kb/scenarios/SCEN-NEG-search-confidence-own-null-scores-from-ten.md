---
title: Too few null scores do not replace the prior
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T17:21:47.186Z'
id: SCEN-NEG-search-confidence-own-null-scores-from-ten
type: scenario
expects: rejection
---
Given fewer than 10 null scores of the knowledge base, when an answer is labelled, then reading those scores is rejected and the frozen prior labels it.