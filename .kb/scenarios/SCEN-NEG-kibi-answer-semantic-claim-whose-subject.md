---
title: An unusable claim key is never reported as a Kibi fault
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T02:14:39.895Z'
id: SCEN-NEG-kibi-answer-semantic-claim-whose-subject
type: scenario
---
Given a claim whose subject key has no usable characters, when kibi model runs, then it writes no claim and its refusal is sent as rejected, never as a fault. usage-telemetry-refusal-routes-e2e.test.ts exercises it.