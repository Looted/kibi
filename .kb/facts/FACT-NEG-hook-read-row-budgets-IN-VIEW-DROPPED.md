---
title: A requirement in view is dropped because the session characters are spent
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: in_view_requirements_dropped_by_session_characters
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T12:27:51.076Z'
id: FACT-NEG-hook-read-row-budgets-IN-VIEW-DROPPED
type: fact
---
A whole-file read of a file whose symbol implements a firm requirement with rests_on shows only another requirement, because earlier hooks spent the session characters, so the governing row is dropped.
