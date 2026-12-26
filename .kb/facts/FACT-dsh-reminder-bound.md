---
title: One reminder at most per session
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: reminders_per_session
operator: lte
value_type: int
value_int: 1
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:46:50.985Z'
claim_key: CLAIM-67FAC05C2F2A5896
claim_text: The dsh plugin must remind an agent at most once per session before a turn ends
text_ref: REQ-dsh-hooks-advise-only
id: FACT-dsh-reminder-bound
type: fact
---
The bound REQ-dsh-hooks-advise-only sets on reminders, in its words: The dsh plugin must remind an agent at most once per session before a turn ends.
