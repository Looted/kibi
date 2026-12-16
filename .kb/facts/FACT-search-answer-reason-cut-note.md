---
title: A cut reason in the kb_search answer says how many sentences were left out and the call that shows it whole
status: active
fact_kind: property_value
subject_key: kibi.search_answer.requirement_reasons
property_key: cut_reason_names_omitted_and_call
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-12DF2B7161CF6FA9
claim_text: a longer one is cut with the opening sentences and the closing sentence kept, and the answer shall say how many sentences were left out and the kb_query call that shows it whole
text_ref: REQ-search-answer-reason-length
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-search-answer-reason-length
origin:
  kind: agent
  recorded_at: '2026-12-16T09:01:40.844Z'
id: FACT-search-answer-reason-cut-note
type: fact
---
Whether a reason the answer cuts carries a note: how many sentences were left out and the kb_query call (with includeBody for a reason that lives in the body) that returns it whole.