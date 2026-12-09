---
title: Dropping what a superseded requirement rested on needs cited words
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: uncited_assumption_drop_accepted
operator: eq
value_type: bool
value_bool: false
claim_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must refuse the write, quoting the omitted items, unless origin.ref cites words changed by that write
text_ref: packages/cli/src/operations/mutation/assumptions.ts
origin:
  kind: agent
  recorded_at: '2026-12-09T12:02:39.496Z'
claim_key: CLAIM-B746823D9BF0589F
id: FACT-PROP-rests-on-drop-needs-cited-words
type: fact
---
A kb_upsert that supersedes requirements and sets a rests_on that omits something they rested on is refused unless its origin.ref cites words that the write changed.
