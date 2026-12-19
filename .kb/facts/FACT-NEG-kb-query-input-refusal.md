---
title: A kb_query input it cannot answer fails as an uncoded error
status: active
fact_kind: property_value
subject_key: kibi.query.input_refusal
property_key: refusal_error_code
operator: eq
value_type: string
value_string: OPERATION_FAILED
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:20.525Z'
id: FACT-NEG-kb-query-input-refusal
type: fact
---
A kb_query call with input it cannot answer fails with a plain Error that carries no code, so it is counted as a failure of the tool rather than a refusal.