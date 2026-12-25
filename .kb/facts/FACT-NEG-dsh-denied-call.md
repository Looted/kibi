---
title: A tool call or step the plugin refuses
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: denies_tool_calls_or_rejects_steps
value_bool: true
value_type: bool
operator: eq
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:45:07.791Z'
id: FACT-NEG-dsh-denied-call
type: fact
---
Opposing assumption for the negative scenario of REQ-dsh-hooks-advise-only: it assumes the value of kibi.dsh_plugin.denies_tool_calls_or_rejects_steps that REQ-dsh-hooks-advise-only forbids.
