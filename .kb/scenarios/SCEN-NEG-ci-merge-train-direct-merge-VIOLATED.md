---
title: 'The merge train breaks: a pull request that needs a train lands directly'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: SCEN-NEG-ci-merge-train-direct-merge-VIOLATED
type: scenario
---
The boarded pull request is behind the base, or a second pull request is admitted, or a train is open, or train checks are configured, or direct merging is turned off. The merge train assembles a train as before instead of merging it directly.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.