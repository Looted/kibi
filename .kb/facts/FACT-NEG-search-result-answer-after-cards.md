---
title: A kb_search result whose answer layer follows the ranked cards
status: active
fact_kind: property_value
subject_key: kibi.search_result.order
property_key: answer_layer_key_position
operator: eq
value_type: int
value_int: 3
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:16.835Z'
id: FACT-NEG-search-result-answer-after-cards
type: fact
---
Given a kb_search result, when its answer layer is not the first key, then Kibi refuses that outcome.