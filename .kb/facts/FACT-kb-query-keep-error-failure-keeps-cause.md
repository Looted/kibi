---
title: kb_query keeps the error underneath and passes coded errors through
status: active
fact_kind: property_value
subject_key: kibi.query.input_refusal
property_key: failure_keeps_cause
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-9031DA422832FFBD
claim_text: The kb_query operation must keep the error underneath as the cause of a query failure that is not a refusal, and must pass a refusal or other coded error through with its code
text_ref: REQ-kb-query-operation-keep-error-underneath
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:26.300Z'
id: FACT-kb-query-keep-error-failure-keeps-cause
type: fact
---
