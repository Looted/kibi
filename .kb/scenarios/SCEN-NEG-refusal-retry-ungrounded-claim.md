---
title: A refused ungrounded claim is retried with the claim no longer modeled
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:58:46.069Z'
id: SCEN-NEG-refusal-retry-ungrounded-claim
type: scenario
---
Given a modeled claim sent with no grounding link, when the write is refused, then the retry does not change the claim status from modeled.