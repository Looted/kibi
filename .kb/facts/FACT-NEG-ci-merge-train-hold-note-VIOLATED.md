---
title: The merge train comments on a held pull request on every run or removes its label
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: held_pull_requests_without_one_note_per_reason_set_or_without_label
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:49:58.591Z'
id: FACT-NEG-ci-merge-train-hold-note-VIOLATED
type: fact
---
A pull request held by a freeze, a missing review or its size gets a new comment on every run, gets none, or loses the train label and has to be boarded again by hand.