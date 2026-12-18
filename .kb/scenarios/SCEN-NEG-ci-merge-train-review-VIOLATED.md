---
title: 'The merge train breaks: the merge train boards a pull request that nobody reviewed'
status: active
expects: rejection
tags:
  - ci
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:46:17.386Z'
id: SCEN-NEG-ci-merge-train-review-VIOLATED
type: scenario
---
A pull request boards with no review, with a review from someone who is not an owner, member or collaborator, with a review of a head that later code commits changed, or after a newer review asked for changes.

This is the failure side the merge train must not produce; scripts/tests/merge-train.test.ts checks it.