---
title: A superseding requirement keeps what the old one rested on
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: superseded_assumptions_dropped_without_warning
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-9DB4FD7926134AFB
claim_text: When a requirement supersedes others without setting rests_on, kb_upsert must record in its rests_on each assumption the superseded requirements rested on, whether it was recorded in their rests_on or only as a stopgap sentence of their recorded reasons
text_ref: packages/cli/src/operations/mutation/assumptions.ts
origin:
  kind: agent
  recorded_at: '2026-12-08T18:16:23.881Z'
id: FACT-PROP-rests-on-carried-on-supersede-count
type: fact
---
A kb_upsert that supersedes requirements and sets no rests_on drops neither what they recorded in rests_on nor a stopgap sentence of their recorded reasons.
