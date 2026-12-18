---
title: 'A pull request adds an executable line that no unit test runs and the '
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:14:26.366Z'
id: SCEN-NEG-ci-unit-coverage-patch-gate-VIOLATED
type: scenario
---
A pull request adds an executable line that no unit test runs and the merge job still passes. This is the failure side the check must not produce; the unit tests for it cover this case.
