---
title: 'Refused: One of the Vibe hooks still prompts the person, denies the tool call or stops it'
status: active
fact_kind: property_value
subject_key: kibi.agent_hooks.guarded_change
property_key: vibe_hooks_that_ask_deny_or_stop_the_call
operator: eq
value_type: int
tags:
  - negative-path
  - levels
value_int: 1
origin:
  kind: agent
  recorded_at: '2026-12-18T21:01:18.784Z'
id: FACT-NEG-vibe-guarded-change-asks-nobody
type: fact
---
One of the Vibe hooks still prompts the person, denies the tool call or stops it, which halts a session nobody is watching.