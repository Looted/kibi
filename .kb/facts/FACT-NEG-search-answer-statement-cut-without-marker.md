---
title: A statement cut at 1,200 characters carries no marker naming the kb_query call
status: active
fact_kind: property_value
subject_key: kibi.search_answer.requirement_statements
property_key: cut_statement_marker_names_kb_query
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T12:28:28.574Z'
id: FACT-NEG-search-answer-statement-cut-without-marker
type: fact
---
A governing statement longer than 1,200 characters is cut with only an ellipsis, so the agent cannot tell what was lost or how to read it whole.