---
title: Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed
status: active
fact_kind: property_value
subject_key: kibi.telemetry.hook_usage_records
property_key: usage_records_without_context_state
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-59981DB2FF690608
claim_text: Every hook usage record for a read or edit must record whether knowledge context was shown or suppressed
tags:
  - lane:ontology
  - telemetry
  - claude
id: FACT-PRED-claude-hook-telemetry-context-shown
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
case_waiver: 'One shared writer builds every hook row from a fixed record shape, so no row can lack this field; the happy-path tests check it.'
case_waiver_approved_by: Piotr Franczyk
---
