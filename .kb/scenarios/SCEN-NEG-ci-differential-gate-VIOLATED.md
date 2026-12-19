---
title: A scenario differs from the last release, nothing declares it and the job passes
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:01:03.237Z'
id: SCEN-NEG-ci-differential-gate-VIOLATED
type: scenario
---
A scenario differs from the last release, nothing declares it and the differential job still passes. This is the failure side the job must not produce; the unit tests for the judge cover this case.
