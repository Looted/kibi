---
title: The shared hook engine must answer every hook event with an advisory allow, including a direct edit under .kb/ and a failure of its own session state.
status: active
fact_kind: property_value
subject_key: kibi.agent_core.hook_engine
property_key: hook_events_not_answered_with_an_advisory_allow
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-4A2DC4748BFC21AA
claim_text: The shared hook engine must answer every hook event with an advisory allow, including a direct edit under .kb/ and a failure of its own session state.
text_ref: REQ-shared-hook-engine-answer-every-hook
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:29.576Z'
id: FACT-hook-engine-non-advisory-answers
type: fact
---
Counts hook events the shared engine answers with anything but an allow that at most carries advisory text, whether the event edits under `.kb/` or the engine cannot store its session state; zero means no hook call is ever held.