---
title: A text that gives an operation's input fields on no line
status: active
fact_kind: property_value
subject_key: kibi.first_write_input_lines
property_key: lines_per_operation_in_each_text
operator: eq
value_type: int
value_int: 0
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T08:13:58.515Z'
id: FACT-NEG-first-write-operation-without-line
type: fact
---
The instructions leave out one of the three writes (kb_record, a new requirement's kb_upsert, a kb_upsert relationship), so an agent that sees tools by name only learns its fields by loading a skill or failing a call.