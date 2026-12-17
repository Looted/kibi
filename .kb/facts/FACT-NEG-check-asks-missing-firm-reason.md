---
title: kb_check of firm code with no recorded reason does not warn
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: check_without_reason_not_warning
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:35:18.544Z'
id: FACT-NEG-check-asks-missing-firm-reason
type: fact
---
Given a firm requirement with no recorded reason and code that implements it, when kb_check covers that code and gives no warning asking for the person's reason, then Kibi refuses that outcome; a recorded reason, or a recorded note that the person gave none, adds no warning.