---
title: A keeps receipt on an edit of older code is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T20:48:48.358Z'
id: SCEN-NEG-assumption-keeps-accepted
type: scenario
---
Given code older than its firm record, when a keeps verdict is accepted for an edit that changes what the rule names, then the assertions in packages/cli/tests/consumer/assumption-flow.test.ts fail.