---
title: A kb_search answer removes evidence in a fixed order
status: active
fact_kind: property_value
subject_key: kibi.search_answer.trim
property_key: evidence_removal_order
operator: eq
value_type: string
value_string: ungoverned,notGoverning,observations,adr_excerpts,tests,scenarios,exceptions,facts
claim_text: 'When an answer must shrink to fit its size budget, Kibi removes, in order: look-alike and superseded rows, observations, ADR excerpts, then each governing requirement''s tests, scenarios, exceptions and extra facts'
text_ref: REQ-search-answer-cuts-governing-last
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-search-answer-cuts-governing-last
origin:
  kind: agent
  recorded_at: '2026-12-16T09:45:00.964Z'
claim_key: CLAIM-29CCCF260A42BAF0
id: FACT-PROP-search-answer-evidence-removal-order
type: fact
---
