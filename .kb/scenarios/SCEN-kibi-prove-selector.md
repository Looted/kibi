---
title: 'Scenario: kibi prove refuses a blank or unmatched integration selector with VALIDATION_FAILED'
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:39.537Z'
tags:
  - kb-refusal
id: SCEN-kibi-prove-selector
type: scenario
---
Given kibi prove run with an integration selector that holds a blank id or matches no proof-bearing test, when it selects tests, then it fails with VALIDATION_FAILED and a message that names the flag to correct.