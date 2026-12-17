---
title: A result shows a replacing requirement without the reasons it replaced
status: active
fact_kind: property_value
subject_key: kibi.requirement.reason
property_key: earlier_reason_hidden_from_result
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:19.457Z'
id: FACT-NEG-search-shows-earlier-reasons
type: fact
---
Given a requirement that supersedes another with a recorded reason, when kb_search or kb_query shows the replacing requirement without the earlier reason, or without saying reason not recorded, Kibi refuses that result.
