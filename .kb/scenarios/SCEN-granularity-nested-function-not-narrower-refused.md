---
title: A coarse class link is refused without naming the function nested in its method
status: active
expects: rejection
text_ref: packages/cli/tests/consumer/ts-declaration-views.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:45:12.322Z'
id: SCEN-granularity-nested-function-not-narrower-refused
type: scenario
---
Given a class whose public method declares a nested callable constant, when a link names the class, then it is refused as coarse, and the refusal offers the method and not the nested function.
