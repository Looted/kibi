---
title: One reminder at most per session
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: reminds_at_most_once_per_session
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-67FAC05C2F2A5896
claim_text: The dsh plugin must remind an agent at most once per session before a turn ends
text_ref: REQ-dsh-hooks-advise-only
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:42:47.973Z'
id: FACT-dsh-reminds-once
type: fact
---
The property kibi.dsh_plugin.reminds_at_most_once_per_session that REQ-dsh-hooks-advise-only states, in its words: The dsh plugin must remind an agent at most once per session before a turn ends.
