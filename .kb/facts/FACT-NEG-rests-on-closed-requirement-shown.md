---
title: What a closed predecessor rested on is left out of search, query and hook results
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: closed_requirement_assumptions_not_shown
operator: eq
value_type: int
value_int: 1
origin:
  kind: agent
  recorded_at: '2026-12-13T09:08:16.797Z'
tags:
  - negative-path
id: FACT-NEG-rests-on-closed-requirement-shown
type: fact
---
An agent reads a requirement that replaced a closed one, and the result shows only what the replacement rests on, so what the closed requirement rested on and the replacement does not hold is invisible to it.