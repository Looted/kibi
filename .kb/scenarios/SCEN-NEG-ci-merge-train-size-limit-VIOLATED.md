---
title: 'The merge train breaks: the merge train boards an oversized pull request'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:24.036Z'
id: SCEN-NEG-ci-merge-train-size-limit-VIOLATED
type: scenario
---
A pull request over the limit boards without the label, or a change of generated files only is refused for its size.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.