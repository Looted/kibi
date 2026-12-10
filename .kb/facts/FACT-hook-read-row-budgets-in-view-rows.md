---
title: A requirement in view or reached by the lines in view is shown within the event limits when the session characters are spent
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: in_view_requirements_dropped_by_session_characters
operator: eq
value_type: int
value_int: 0
claim_text: A read or search hook must show a requirement that a symbol in view implements, or that the lines in view reach through a call or a setting they read, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without
text_ref: REQ-hook-read-row-budgets
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-hook-read-row-budgets
origin:
  kind: agent
  recorded_at: '2026-12-09T12:27:48.503Z'
claim_key: CLAIM-08637501BD0B62CB
id: FACT-hook-read-row-budgets-in-view-rows
type: fact
---
A hook that reads code whose symbol implements a requirement, or whose lines call a function or read a setting that a requirement is linked to, drops that requirement the session has not shown because earlier hooks spent the session characters, so the rule that governs the code is never seen.
