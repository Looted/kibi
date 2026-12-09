---
title: A receipt about to age out is left out
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:11.245Z'
id: SCEN-NEG-kibi-prove-expiring-within-hours-select-VIOLATED
type: scenario
---
`--expiring-within` judges expiry at the current clock, or drops a test from the selection that the selector or shard would have kept, so a receipt that ages out inside the window is not re-proved in time.

This is the failure side the option must not produce; packages/cli/tests/commands/prove-shard.test.ts and packages/cli/tests/commands-coverage/prove.test.ts check it.
