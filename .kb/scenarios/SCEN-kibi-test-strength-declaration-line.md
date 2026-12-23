---
title: An arrow function whose body never ran is not counted as executed
status: active
expects: rejection
tags:
  - negative-path
text_ref: packages/cli/tests/consumer/test-strength-primitives.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T09:31:20.271Z'
id: SCEN-kibi-test-strength-declaration-line
type: scenario
---
Given an LCOV trace in which only the declaration line of an arrow function ran, when a consumer verifies the trace against the symbol spans, then that symbol is reported uncovered, while an arrow function whose body ran is counted.