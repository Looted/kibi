---
title: A write that reports no conflict without warning about older code is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T19:07:54.771Z'
id: SCEN-NEG-write-silent-about-older-code
type: scenario
---
Given a related firm requirement whose code is older than its record, when a later write returns no warning that a no-conflict outcome compares records and not code, then the assertions in packages/cli/tests/consumer/code-predates-record.test.ts fail.