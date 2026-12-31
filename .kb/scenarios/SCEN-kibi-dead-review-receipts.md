---
title: A removed symbol leaves a sibling verdict behind
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T23:06:03.256Z'
id: SCEN-kibi-dead-review-receipts
type: scenario
---
Given a symbol with a sibling verdict, when a staged change removes the symbol, then kibi check --staged prints the git rm command for the verdict file and does not block on it.
