---
title: The merge train merges a pull request directly that a train had to prove
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_merged_directly_without_up_to_date_passing_head
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: FACT-NEG-ci-merge-train-direct-merge-VIOLATED
type: fact
---
A pull request that is behind the base, one of several admitted, or boarded while train checks are configured is merged directly, so the base holds a tree no check proved.