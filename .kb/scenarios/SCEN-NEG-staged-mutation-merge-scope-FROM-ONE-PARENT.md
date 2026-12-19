---
title: Staged mutation check does not mutate what a merge brings in unchanged from one parent
status: active
tags:
  - mutation
  - pre-commit
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T13:59:57.451Z'
id: SCEN-NEG-staged-mutation-merge-scope-FROM-ONE-PARENT
type: scenario
---
Given a merge in progress whose staged changes all match the merged branch, such as an untested branch that branch added to a gated module, when the pre-commit mutation check runs, then it reports that no file differs from every parent, exits 0 and does not start Stryker.