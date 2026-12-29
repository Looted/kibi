---
title: Nested functions do not make a link on their enclosing function coarse
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:55:45.990Z'
id: SCEN-granularity-nested-function-not-narrower
type: scenario
---
Given an exported function with a nested function and a nested callable constant, when the granularity check judges a link on the enclosing function, then it finds no narrower behavioral symbol, while a class with a public method is still coarse.

The two-view TypeScript index test exercises it.
