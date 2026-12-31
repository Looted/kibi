---
title: The merge train ejects a receipt conflict with an earlier train member
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: in_train_receipt_conflicts_ejected
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
id: FACT-NEG-ci-merge-train-receipt-conflict-within-train-wait-VIOLATED
type: fact
---
A pull request that would board cleanly once the earlier one has landed and been re-proved loses its label and its place.