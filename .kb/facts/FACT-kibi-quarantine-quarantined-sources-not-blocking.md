---
title: quarantined sources not reported as blocking
status: active
fact_kind: property_value
subject_key: kibi.check.source_quarantined
property_key: quarantined_sources_not_reported_as_blocking
operator: eq
value_type: int
value_int: 0
canonical_key: kibi.check.source_quarantined.quarantined_sources_not_reported_as_blocking.eq.0
claim_key: CLAIM-EA308B256FA478F1
claim_text: kb_check, kibi check, the staged gate and CI must report each quarantined source as a blocking violation of rule source-quarantined that names the source, its error code and its fix. kb_status must not report fresh while a quarantined source remains, and kibi doctor must list it
text_ref: packages/cli/src/public/operations/source-quarantine.ts
origin:
  kind: agent
  recorded_at: '2026-12-14T13:35:05.823Z'
id: FACT-kibi-quarantine-quarantined-sources-not-blocking
type: fact
---
