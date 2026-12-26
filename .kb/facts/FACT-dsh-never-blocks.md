---
title: The plugin never denies a call or rejects a step
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: denies_tool_calls_or_rejects_steps
operator: eq
value_type: bool
value_bool: false
claim_key: CLAIM-FA375417802261E2
claim_text: The dsh plugin must never deny a tool call or reject a step
text_ref: REQ-dsh-hooks-advise-only
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:42:53.363Z'
id: FACT-dsh-never-blocks
type: fact
---
The property kibi.dsh_plugin.denies_tool_calls_or_rejects_steps that REQ-dsh-hooks-advise-only states, in its words: The dsh plugin must never deny a tool call or reject a step.
