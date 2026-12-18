---
title: A weakened test fails on the new code and the command still exits zero
status: active
expects: rejection
tags:
  - negative-path
text_ref: Given a firm requirement whose test was weakened in the same change as the code it covers, when kibi proof replay-base runs, then the old test is reported fails, no proof receipt is written, the workspace is left unchanged and the exit code is still zero.
origin:
  kind: agent
  recorded_at: '2026-12-17T10:05:10.356Z'
id: SCEN-NEG-kibi-proof-replay-base-weakened-test
type: scenario
---
Given a firm requirement whose test was weakened in the same change as the code it covers, when kibi proof replay-base runs, then the old test is reported fails, no proof receipt is written, the workspace is left unchanged and the exit code is still zero.

This is the failure side of the replay: a failing old test is a finding to read, never a refusal. packages/cli/tests/consumer/proof-replay-base.test.ts "a weakened test fails on the new code" exercises it.
