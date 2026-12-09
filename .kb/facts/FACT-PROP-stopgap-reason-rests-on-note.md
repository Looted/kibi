---
title: A stopgap reason with nothing in rests_on is pointed at rests_on
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: stopgap_reason_without_rests_on_noted
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-47D05D334EF962CA
claim_text: When a requirement write leaves its rests_on empty and its reason has a sentence that reads like a stopgap (for now, until, temporary, for the time being), kb_upsert must warn, quoting that sentence, that what it rests on belongs in rests_on
text_ref: packages/cli/src/operations/mutation/assumptions.ts
origin:
  kind: agent
  recorded_at: '2026-12-08T17:42:00.723Z'
id: FACT-PROP-stopgap-reason-rests-on-note
type: fact
---
