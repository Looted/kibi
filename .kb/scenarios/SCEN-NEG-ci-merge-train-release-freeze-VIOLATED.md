---
title: 'The merge train breaks: the merge train boards a feature pull request during a release freeze'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:10.506Z'
id: SCEN-NEG-ci-merge-train-release-freeze-VIOLATED
type: scenario
---
A feature pull request boards inside the freeze window, a malformed freeze file lifts the freeze, or the train comments again on every run.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.