---
title: A dsh turn with no Kibi context
status: active
fact_kind: property_value
subject_key: kibi.dsh_plugin
property_key: adds_context_to_prompts_and_tool_results
value_bool: false
value_type: bool
operator: eq
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:44:45.574Z'
id: FACT-NEG-dsh-no-context
type: fact
---
Opposing assumption for the negative scenario of REQ-dsh-hooks-advise-only: it assumes the value of kibi.dsh_plugin.adds_context_to_prompts_and_tool_results that REQ-dsh-hooks-advise-only forbids.
