---
title: A cut reason in a kb_search answer without its marker
status: active
fact_kind: property_value
subject_key: kibi.search_result.order
property_key: cut_reasons_without_marker_count
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T09:51:40.551Z'
id: FACT-NEG-search-result-cut-reason-without-marker
type: fact
---
Given a reason the answer cut, when the answer gives no marker directly after the reason text naming the kb_query call that shows it whole, then Kibi refuses that outcome.