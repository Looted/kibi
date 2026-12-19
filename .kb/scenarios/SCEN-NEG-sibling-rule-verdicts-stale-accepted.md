---
title: A verdict made before the statement or the code changed still clears the gate
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:36:07.251Z'
tags:
  - negative-path
  - commit-gate
  - sibling-rules
id: SCEN-NEG-sibling-rule-verdicts-stale-accepted
type: scenario
---
Given a verdict recorded for the previous statement or the previous code, a verdict for a requirement that is not a sibling, a test that does not cover the symbol or a reason of fewer than six words, when the route accepts it or the gate counts it as current, the test assertions fail.