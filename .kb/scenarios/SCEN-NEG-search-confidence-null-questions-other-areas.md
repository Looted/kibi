---
title: A requirement is never asked against its own area
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T17:21:30.093Z'
id: SCEN-NEG-search-confidence-null-questions-other-areas
type: scenario
expects: rejection
---
Given a sampled requirement with fewer than three current requirements in other areas, when the null questions are built, then pairing it with its own area to fill the question is rejected: it gives no question.