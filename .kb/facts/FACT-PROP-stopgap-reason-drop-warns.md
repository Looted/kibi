---
title: A rewritten reason that drops a stopgap sentence is warned
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: dropped_stopgap_reason_noted
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-BEDFC55EB1EE5A2A
claim_text: When an update to a requirement with no rests_on rewrites its reason so that a stopgap sentence of the old reason is gone, kb_upsert must warn, quoting the dropped sentence, that it belongs in rests_on
text_ref: packages/cli/src/operations/mutation/assumptions.ts
origin:
  kind: agent
  recorded_at: '2026-12-08T23:33:15.293Z'
id: FACT-PROP-stopgap-reason-drop-warns
type: fact
---
