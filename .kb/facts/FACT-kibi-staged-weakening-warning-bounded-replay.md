---
title: The gate replays only after a check was lost or loosened, within a time bound
status: active
fact_kind: property_value
subject_key: kibi.staged_weakening_warning
property_key: replay_policy
operator: eq
value_type: set
claim_key: CLAIM-E0928B9B71652526
claim_text: The gate must replay a test only when the comparison of its checks finds a lost or loosened check, and must bound the replay in time
origin:
  kind: agent
  recorded_at: '2026-12-17T17:44:09.287Z'
value_set:
  - replay_only_after_check_loss
  - replay_time_bounded
id: FACT-kibi-staged-weakening-warning-bounded-replay
type: fact
---
The gate replays only after a check was lost or loosened, within a time bound.