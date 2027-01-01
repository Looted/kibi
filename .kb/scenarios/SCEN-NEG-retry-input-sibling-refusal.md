---
title: A refused sibling verdict call is retried without some of its reviews
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T13:37:58.498Z'
id: SCEN-NEG-retry-input-sibling-refusal
type: scenario
---
Given a kb_review_firm_edit call in which only one of several sibling verdicts is refused, when the retry is built, then no review of the call is left out of it and no accepted review is changed.
