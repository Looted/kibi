---
title: A hook call is held by a direct .kb edit or a broken state store
status: active
fact_kind: property_value
subject_key: kibi.agent_core.hook_engine
property_key: hook_events_not_answered_with_an_advisory_allow
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:58:40.191Z'
id: FACT-NEG-hook-engine-non-advisory-answers
type: fact
---
A direct edit under `.kb/`, or state that cannot be written, makes the engine block, ask or throw, and the session stops at its hook.