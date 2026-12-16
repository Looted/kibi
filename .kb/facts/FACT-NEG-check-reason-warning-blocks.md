---
title: The missing-reason warning blocks the commit
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: reason_warning_blocks_commit
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:35:22.489Z'
id: FACT-NEG-check-reason-warning-blocks
type: fact
---
Given a warning that a firm requirement records no reason, when it makes kb_check refuse the commit or changes its exit code, then Kibi refuses that outcome.