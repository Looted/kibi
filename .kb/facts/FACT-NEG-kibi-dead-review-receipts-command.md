---
title: The staged check gives no command for a dead receipt
status: active
fact_kind: property_value
subject_key: kibi.review_receipts.removed_code
property_key: staged_check_names_removal_command
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T04:51:26.375Z'
id: FACT-NEG-kibi-dead-review-receipts-command
type: fact
---
The staged check leaves a dead review receipt in place without naming the command that removes it.