---
title: A receipt conflict with an earlier train member only waits for the next train
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: in_train_receipt_conflicts_ejected
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
claim_key: CLAIM-355103FBF373DD29
claim_text: when its only conflict is in the receipts of an earlier pull request in the same train, it waits for the next train
id: FACT-ci-merge-train-receipt-conflict-within-train-wait
type: fact
---
Counts pull requests ejected although their only conflict is in the proof receipts of an earlier pull request in the same train; zero means each one keeps its label and waits for the next train.