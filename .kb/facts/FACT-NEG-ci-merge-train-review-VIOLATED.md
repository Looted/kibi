---
title: The merge train boards a pull request that nobody reviewed
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_without_a_passing_review_of_their_current_head
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T14:44:18.142Z'
id: FACT-NEG-ci-merge-train-review-VIOLATED
type: fact
---
A pull request boards on a review of an older head that later commits changed, on a comment from a stranger, or on a review that a newer one overturned.