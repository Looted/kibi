---
title: A full check lists its findings in the order its collectors finish
status: active
fact_kind: property_value
subject_key: kibi.check.collectors
property_key: merges_in_rule_order
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
  - check
origin:
  kind: agent
  recorded_at: '2026-12-19T18:30:25.950Z'
id: FACT-CASE-check-collectors-merge-fixed-order-COMPLETION-ORDER
type: fact
---
The failure case: the findings follow the order in which the collectors finish instead of the order of the rules.