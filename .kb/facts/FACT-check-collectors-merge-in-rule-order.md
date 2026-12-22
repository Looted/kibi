---
title: A full check merges its collectors in the fixed order of the rules
status: active
fact_kind: property_value
subject_key: kibi.check.collectors
property_key: merges_in_rule_order
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-B7E6C90B97F631EC
claim_text: kibi check and kb_check must run their independent collectors at the same time and must list the findings in the fixed order of the rules and report the failure of the first collector in that order, whichever collector finishes first
tags:
  - check
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-19T18:27:38.115Z'
id: FACT-check-collectors-merge-in-rule-order
type: fact
---
A full check lists the findings of its concurrent collectors in the fixed order of the rules and reports the first failure in that order.