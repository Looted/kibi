---
title: A superseding requirement keeps what the old one rested on
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: superseded_assumptions_dropped_without_warning
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-A55C6CAE5729C945
claim_text: When a requirement supersedes others and its write does not set rests_on, kb_upsert must record in its rests_on every assumption the superseded requirements recorded in theirs; when the write sets rests_on and leaves one of them out, kb_upsert must warn and name it
text_ref: packages/cli/src/operations/mutation/assumptions.ts
origin:
  kind: agent
  recorded_at: '2026-12-08T18:16:23.881Z'
id: FACT-PROP-rests-on-carried-on-supersede-count
type: fact
---
A kb_upsert that supersedes requirements drops none of the assumptions they recorded in rests_on without a warning that names it.