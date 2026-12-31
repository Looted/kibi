---
title: A stray value field is moved over a value that fits the declared value_type
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:58:31.729Z'
id: SCEN-NEG-refusal-retry-typed-value
type: scenario
---
Given value_type int with value_int 5 beside value_string "7", when the write is refused, then the retry does not hold 7 and names value_string as left out.