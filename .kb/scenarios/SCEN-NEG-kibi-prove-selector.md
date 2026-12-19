---
title: A blank or unmatched integration selector fails as an uncoded error (rejected)
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:40.819Z'
tags:
  - negative-path
id: SCEN-NEG-kibi-prove-selector
type: scenario
---
Given kibi prove run with an integration selector that holds a blank id or matches no proof-bearing test, where it would throw a plain Error, when it selects tests, then Kibi rejects it with VALIDATION_FAILED and a message that names the flag to correct.