---
title: A refused mistyped fact value is retried in the field of its value_type
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T12:40:22.265Z'
id: SCEN-refusal-retry-typed-value
type: scenario
---
Given a property value fact that declares value_type int and holds value_int 5 beside value_string "7", when the write is refused, then its retry input keeps value_int 5 and the refusal names value_string as left out; given only value_string "365" under value_type int, the retry holds value_int 365.