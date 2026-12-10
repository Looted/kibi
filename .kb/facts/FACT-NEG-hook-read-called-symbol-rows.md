---
title: A requirement of a called symbol is never shown
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: called_symbol_requirements_shown_after_in_view_rows
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:35:16.606Z'
id: FACT-NEG-hook-read-called-symbol-rows
type: fact
---
A hook reads a handler that calls a function a requirement is linked to, and shows nothing about that requirement, so the reader never learns the rule applies to the call.
