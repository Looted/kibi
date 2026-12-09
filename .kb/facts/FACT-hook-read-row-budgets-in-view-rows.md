---
title: A requirement in view is shown within the event limits when the session characters are spent
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: in_view_requirements_dropped_by_session_characters
operator: eq
value_type: int
value_int: 0
claim_text: A read or search hook must show a requirement that a symbol in view implements, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without
text_ref: REQ-hook-read-row-budgets
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-hook-read-row-budgets
origin:
  kind: agent
  recorded_at: '2026-12-09T12:27:48.503Z'
claim_key: CLAIM-6A81A27914DDBD92
id: FACT-hook-read-row-budgets-in-view-rows
type: fact
---
A hook that reads code whose symbol implements a requirement the session has not shown drops that requirement because earlier hooks spent the session characters, so the rule that governs the code is never seen.
