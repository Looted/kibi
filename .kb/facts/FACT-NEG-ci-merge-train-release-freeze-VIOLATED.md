---
title: The merge train boards a feature pull request during a release freeze
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_during_release_freeze_that_are_not_release_work
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:43:58.282Z'
id: FACT-NEG-ci-merge-train-release-freeze-VIOLATED
type: fact
---
A feature pull request that carries the train label boards a train inside the freeze window, so a release is cut from a branch that kept changing.