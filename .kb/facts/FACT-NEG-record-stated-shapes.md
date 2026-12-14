---
title: 'Not so: kb_record records the canonical requirement for a near-miss input and ignores type, title and tags'
status: active
fact_kind: property_value
subject_key: kibi.kb_record
property_key: near_miss_input_records_canonical_requirement
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:02.005Z'
id: FACT-NEG-record-stated-shapes
type: fact
---
An agent sends an alias that contradicts the canonical field and Kibi picks one silently, so the stored requirement says something the caller did not send.
