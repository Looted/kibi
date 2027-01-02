---
title: kb_record records the canonical requirement for a near-miss input and uses a passed title
status: active
fact_kind: property_value
subject_key: kibi.kb_record
property_key: near_miss_input_records_canonical_requirement
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-9CACA74DAC7F21B8
claim_text: kb_record must accept a code entry written as "file#symbol", or as one entry not wrapped in a list, origin.ref in place of quote, and rationale in place of why, and record the same requirement it records for the canonical input. kb_record must ignore type and tags, which it derives itself, and use a title the caller passes, trimmed, instead of the derived one
text_ref: REQ-kb-record-takes-title-stated-shapes
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2027-01-01T16:55:51.233Z'
id: FACT-PROP-record-near-miss-input-titled
type: fact
---
The first two clauses of the requirement: the near-miss shapes kb_record reads, and what it derives or takes from the caller.