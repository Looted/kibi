---
title: A blank or unmatched integration selector fails as an uncoded error
status: active
fact_kind: property_value
subject_key: kibi.proof.prove_selector_refusal
property_key: refusal_error_code
operator: eq
value_type: string
value_string: OPERATION_FAILED
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:36.874Z'
id: FACT-NEG-kibi-prove-selector
type: fact
---
A blank or unmatched integration selector fails with a plain Error that carries no code, so it is counted as an uncaught crash of kibi prove.