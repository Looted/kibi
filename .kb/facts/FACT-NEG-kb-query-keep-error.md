---
title: A kb_query failure hides the error underneath
status: active
fact_kind: property_value
subject_key: kibi.query.input_refusal
property_key: failure_keeps_cause
operator: eq
value_type: bool
value_bool: false
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:29.025Z'
id: FACT-NEG-kb-query-keep-error
type: fact
---
A kb_query failure is wrapped without its cause, and a coded error loses its code in the wrapper, so unrelated crashes share one fingerprint.