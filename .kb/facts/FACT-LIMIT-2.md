---
id: FACT-LIMIT-2
title: Maximum of Two
status: archived
created_at: 2026-02-20T13:00:00Z
updated_at: 2026-04-21T10:00:00Z
tags: [cardinality]
fact_kind: property_value
subject_key: kibi.user.role_assignment
property_key: max_roles
operator: lte
value_type: int
value_int: 2
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
type: fact
---
A strict upper bound of at most 2 items.
As a `property_value` fact in the strict lane, it provides machine-interpretable
semantics for requirements that must enforce specific limits on the `kibi.user.role_assignment` subject.
