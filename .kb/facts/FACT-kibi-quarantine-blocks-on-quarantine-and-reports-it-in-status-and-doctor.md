---
title: blocks on quarantine and reports it in status and doctor
status: active
fact_kind: property_value
subject_key: kibi.check.source_quarantined
property_key: blocks_on_quarantine_and_reports_it_in_status_and_doctor
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.check.source_quarantined.blocks_on_quarantine_and_reports_it_in_status_and_doctor.eq.true
claim_key: CLAIM-EA308B256FA478F1
claim_text: kb_check, kibi check, the staged gate and CI must report each quarantined source as a blocking violation of rule source-quarantined that names the source, its error code and its fix. kb_status must not report fresh while a quarantined source remains, and kibi doctor must list it
text_ref: packages/cli/src/public/operations/source-quarantine.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T11:10:57.795Z'
id: FACT-kibi-quarantine-blocks-on-quarantine-and-reports-it-in-status-and-doctor
type: fact
---
