---
title: A statement cut at 1,200 characters carries a marker naming the kb_query call that shows it whole
status: active
fact_kind: property_value
subject_key: kibi.search_answer.requirement_statements
property_key: cut_statement_marker_names_kb_query
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-DCE8F44FB3697AA5
claim_text: a longer one is cut with a marker naming the kb_query call that shows it whole
text_ref: REQ-search-answer-statement-length
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-search-answer-statement-length
origin:
  kind: agent
  recorded_at: '2026-12-16T11:16:35.879Z'
id: FACT-PROP-search-answer-statement-cut-marker
type: fact
---
Whether a statement the answer cuts carries a marker (`statementCut`): the exact kb_query call that returns it whole, with includeBody when the statement derives from the requirement's body.