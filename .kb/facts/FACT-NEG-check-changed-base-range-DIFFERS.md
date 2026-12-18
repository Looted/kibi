---
title: A range check gives a verdict kibi check --staged would not give for the same diff, or writes the real repository
status: active
fact_kind: property_value
subject_key: kibi.check
property_key: range_verdicts_unlike_staged_gate
operator: gt
value_type: int
value_int: 0
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-17T16:51:18.597Z'
id: FACT-NEG-check-changed-base-range-DIFFERS
type: fact
---
The failure side of REQ-kibi-check-changed-base-ref-kb: a kibi check --changed --base verdict that differs from kibi check --staged on the same diff, or that writes the real index, HEAD or working tree.
