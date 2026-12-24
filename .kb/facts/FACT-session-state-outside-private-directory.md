---
title: The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user.
status: active
fact_kind: property_value
subject_key: kibi.agent_core.session_state
property_key: state_uses_outside_a_private_directory_of_the_current_user
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-2E9A6EDF0EDB47E6
claim_text: The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user.
text_ref: REQ-shared-session-state-store-keep-state
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:57.890Z'
id: FACT-session-state-outside-private-directory
type: fact
---
Counts reads and writes of session state that leave the current user's own temporary directory or go through a state directory that is a symlink or another user's; zero means the hooks trust only state their user owns.