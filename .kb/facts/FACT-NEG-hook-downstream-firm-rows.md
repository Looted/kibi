---
title: A firm requirement of code that imports the file is never shown
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: downstream_firm_requirements_shown_once_per_session
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-11T17:53:44.753Z'
id: FACT-NEG-hook-downstream-firm-rows
type: fact
---
An agent reads or edits a shared module and sees nothing about the firm requirements of the code that imports it, or sees the same requirement again from the edit note after a read row named it, so the rule never reaches the reader of the module or reaches it twice.