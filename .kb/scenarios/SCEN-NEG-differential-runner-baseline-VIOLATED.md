---
title: The run compares against the wrong baseline or accepts a malformed scenario
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:29:49.222Z'
id: SCEN-NEG-differential-runner-baseline-VIOLATED
type: scenario
---
The run compares against something other than the last published release, or accepts a malformed scenario, and passes. This is the failure side the runner must not produce; the unit tests for the baseline, sides and corpus modules cover this case.
