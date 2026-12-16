---
title: A governing requirement's reason in the kb_search answer is shown whole up to 1,200 characters
status: active
fact_kind: property_value
origin:
  kind: agent
  recorded_at: '2026-11-16T10:21:00.543Z'
subject_key: kibi.search_answer.requirement_reasons
property_key: reason_text_whole_max_chars
operator: eq
value_type: int
value_int: 1200
claim_key: CLAIM-A81768E884694B73
claim_text: A governing requirement's reason in the kb_search answer shall be shown whole when it is at most 1,200 characters
text_ref: REQ-search-answer-reason-length
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-search-answer-reason-length
distinct_from:
  - kibi.search.answer_limits.excerpt_chars
id: FACT-search-answer-reason-length
type: fact
---
The longest reason text, in characters, the answer gives whole for one governing requirement; a longer reason is cut.

The bound is the reason limit of the search answer, a different limit from the ADR decision excerpt (280 characters). The arithmetic proof re-checks this value against the limit in the code.