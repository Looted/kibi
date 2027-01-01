---
title: A claim key with no usable characters is refused as bad input
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T01:59:51.700Z'
id: SCEN-kibi-answer-semantic-claim-whose-subject
type: scenario
---
Given a semantic claim whose subject or property key normalizes to an empty value, when Kibi normalizes it, then it refuses with VALIDATION_FAILED and names the key. strict-modeling.test.ts exercises it.