---
title: Every edited hook usage record must list the requirements that the edited file's symbols implement
status: active
tags:
  - lane:ontology
  - telemetry
  - claude
claim_key: CLAIM-EE6C75617395047E
claim_text: Every edited hook usage record must list the requirements that the edited file's symbols implement
text_ref: .kb/requirements/REQ-claude-hook-usage-telemetry-v2.md
fact_kind: property_value
subject_key: kibi.telemetry.hook_usage_records
property_key: edit_records_without_implemented_requirement_ids
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-10-04T02:13:00.997Z'
id: FACT-PRED-claude-hook-telemetry-requirement-ids
type: fact
case_waiver: 'One shared writer builds every hook row from a fixed record shape, so no row can lack this field; the happy-path tests check it.'
case_waiver_approved_by: Piotr Franczyk
---
