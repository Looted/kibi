---
title: Failing fields missing from a rejection of kb_record, kb_upsert or kb_review_firm_edit
status: active
fact_kind: property_value
subject_key: kibi.operation_result
property_key: failing_fields_missing_from_rejection
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-E38003A1EDA6C282
claim_text: 'When kb_record, kb_upsert or kb_review_firm_edit rejects an input, the rejection must list every failing field and carry a retry input: the caller''s input with each fix Kibi can make itself already applied, and a named placeholder for each value only the caller can supply'
text_ref: REQ-input-refusal-carries-retry
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-input-refusal-carries-retry
origin:
  kind: agent
  recorded_at: '2026-12-13T23:28:31.740Z'
id: FACT-PROP-input-refusal-fields-listed
type: fact
---
