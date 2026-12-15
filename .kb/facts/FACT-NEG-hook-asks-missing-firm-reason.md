---
title: A hook shows a firm requirement with no reason and does not ask for one
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: firm_requirement_without_reason_not_asked
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:25:40.217Z'
id: FACT-NEG-hook-asks-missing-firm-reason
type: fact
---
Given a firm requirement with no recorded reason, when a hook shows it without the line that asks for the person's reason, then Kibi refuses that outcome; a default requirement, one with a recorded reason, or one whose reason cannot be read shows no such line.
