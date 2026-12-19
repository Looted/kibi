---
title: A host-specific value reaches the compared output
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:29:44.328Z'
id: SCEN-NEG-differential-runner-isolation-VIOLATED
type: scenario
---
A host-specific value reaches the compared output and the run passes. This is the failure side the runner must not produce; the unit tests for the normalizer and harness cover this case.
