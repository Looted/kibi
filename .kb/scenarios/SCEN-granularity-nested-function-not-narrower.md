---
title: Nested functions do not make a link on their enclosing function coarse
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:55:45.990Z'
id: SCEN-granularity-nested-function-not-narrower
type: scenario
---
Given an exported function with a nested function and a nested callable constant, when a link names the enclosing function, then it is accepted as narrow, while a link on a class with a public method is refused as coarse.
