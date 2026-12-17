---
title: 'Not so: A kb_record statement that matches a current requirement returns it and writes nothing'
status: active
fact_kind: property_value
subject_key: kibi.kb_record
property_key: duplicate_statement_returns_current_requirement_and_writes_nothing
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:14.391Z'
id: FACT-NEG-record-duplicate-statement
type: fact
---
A repeated kb_record call records the same rule a second time under a new id.
