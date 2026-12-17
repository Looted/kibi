---
title: An exception with no said reason in rests_on is written without the ask
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: exception_reason_not_asked
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T09:17:38.239Z'
id: FACT-NEG-rests-on-exception-reason-asked
type: fact
---
An agent writes a requirement that leaves something out of its rule, with a rests_on that holds only a code fact, and the result asks for nothing, so the person's reason for the exception is never recorded.
