---
title: A governing requirement's statement in the kb_search answer is shown whole up to 1,200 characters
status: active
fact_kind: property_value
subject_key: kibi.search_answer.requirement_statements
property_key: statement_whole_max_chars
operator: eq
value_type: int
value_int: 1200
claim_key: CLAIM-FB47BF5AB55E85A8
claim_text: A governing requirement's statement in the kb_search answer shall be shown whole when it is at most 1,200 characters
text_ref: REQ-search-answer-statement-length
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-search-answer-statement-length
origin:
  kind: agent
  recorded_at: '2026-12-16T11:16:32.261Z'
id: FACT-PROP-search-answer-statement-whole-max-chars
type: fact
distinct_from:
  - kibi.search_answer.requirement_reasons.reason_text_whole_max_chars
  - kibi.search.answer_limits.excerpt_chars
---
The longest statement, in characters, the answer gives whole for one governing requirement; a longer statement is cut with a marker. A different limit from the reason limit (1,200, REQ-search-answer-reason-length) and from the ADR decision excerpt (280). The arithmetic proof re-checks this value against SEARCH_ANSWER_LIMITS.statementChars.