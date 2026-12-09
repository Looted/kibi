---
title: What a current requirement rests on is left out of search and hook rows
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: rests_on_shown_with_current_requirement
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:12:17.341Z'
id: FACT-NEG-rests-on-shown-with-requirement
type: fact
---
An agent searches for a requirement or reads its code, and the card, answer or hook row shows the requirement without the assumption it rests on, so the agent cannot see when the decision stops holding.