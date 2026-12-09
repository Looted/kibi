---
title: A rewritten reason that drops a stopgap sentence goes unmentioned
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: dropped_stopgap_reason_noted
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:33:18.200Z'
id: FACT-NEG-stopgap-reason-drop-warns
type: fact
---
An agent rewrites a requirement's reason, leaves rests_on empty, and the old reason's stopgap sentence is gone from the new one, and the result says nothing, so the stopgap is lost with the old wording.
