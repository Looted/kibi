---
title: The replay-base report gives each test one of six verdicts
status: active
fact_kind: property_value
subject_key: kibi.proof_replay_base
property_key: verdict_classes
operator: eq
value_type: set
value_set:
  - passes
  - expected_change
  - possible_weakening
  - behaviour_changed
  - not_runnable
  - skipped
claim_key: CLAIM-CBA54ED2899165E8
claim_text: 'Kibi proof replay-base must give each replayed test one verdict: passes, expected_change, possible_weakening, behaviour_changed, not_runnable or skipped'
origin:
  kind: agent
  recorded_at: '2026-12-17T15:21:41.090Z'
id: FACT-kibi-proof-replay-base-verdict-classes
type: fact
---
