---
title: A private member or a repeated nested name cannot be linked
status: active
expects: rejection
text_ref: packages/cli/tests/consumer/ts-declaration-views.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:45:01.481Z'
id: SCEN-ts-declaration-index-views-refused
type: scenario
---
Given an unexported class with a private method and a function body that declares one nested name twice, when a link names either, then it is refused.
