---
title: 'The merge train breaks: a held pull request is told again on every run or loses its label'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:50:09.895Z'
id: SCEN-NEG-ci-merge-train-hold-note-VIOLATED
type: scenario
---
A held pull request gets a comment on every run, gets no comment at all, or has its train label removed and waits for someone to board it again.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.