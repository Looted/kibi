---
title: The merge train ejects a receipt-only conflict
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: receipt_only_conflicts_ejected
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
id: FACT-NEG-ci-merge-train-receipt-conflict-refresh-VIOLATED
type: fact
---
A pull request whose only conflict is in proof receipts is removed from the train and loses its label, so it costs a new round of CI and proof for content nobody wrote by hand.