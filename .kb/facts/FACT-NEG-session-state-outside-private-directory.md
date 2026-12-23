---
title: The store trusts a symlinked or foreign-owned state directory
status: active
fact_kind: property_value
subject_key: kibi.agent_core.session_state
property_key: state_uses_outside_a_private_directory_of_the_current_user
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:58:45.582Z'
id: FACT-NEG-session-state-outside-private-directory
type: fact
---
A state directory is a symlink or belongs to another user; the store must refuse it instead of reading or writing through it.