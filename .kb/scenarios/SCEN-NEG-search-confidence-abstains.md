---
title: Hiding results because of a label is rejected
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T10:24:30.115Z'
id: SCEN-NEG-search-confidence-abstains
type: scenario
---
Given a search labelled low confidence, when the answer is built, then an answer that leaves out a card because of the label is rejected.