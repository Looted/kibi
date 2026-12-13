---
title: No omitted assumption is dropped without the person's quoted words
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: omitted_assumptions_dropped_without_quote
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-13T09:08:11.681Z'
claim_text: When a requirement that supersedes others is written with a rests_on that omits something they rested on, kb_upsert must keep each omitted item in the new rests_on and say so, unless origin.ref quotes the person saying that item no longer holds
text_ref: packages/cli/src/operations/mutation/assumptions.ts
claim_key: CLAIM-87DEBEABF929F259
id: FACT-PROP-rests-on-drop-needs-cited-words
type: fact
---
