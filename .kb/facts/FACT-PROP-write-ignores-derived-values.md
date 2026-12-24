---
title: Writes refused because they send back a derived value
status: active
fact_kind: property_value
subject_key: kibi.sent_back_values
property_key: writes_refused_for_a_derived_value_sent_back
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-24T09:24:23.540Z'
tags:
  - strict-modeling
  - lane:strict
claim_key: CLAIM-C0709ED08B812D2B
claim_text: A write must leave out a relationship row field or symbol coordinate that Kibi derives, and list it in its result, instead of refusing the write
text_ref: REQ-write-ignores-derived-values
id: FACT-PROP-write-ignores-derived-values
type: fact
---
Writes refused because they send back a derived value.
