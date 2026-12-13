---
status: active
fact_kind: property_value
subject_key: kibi.kb_record
operator: eq
value_type: int
text_ref: REQ-kb-record-upsert-equivalence
title: kb_record dryRun returns the payload and writes nothing
property_key: record_dry_run_writes
value_int: 0
claim_key: CLAIM-BE283B9E5B0AE89C
claim_text: Such a kb_record call with dryRun:true must return that payload and kb_upsert's dry-run result for it, and write nothing
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - kb-record
origin:
  kind: agent
  recorded_at: '2026-12-13T19:46:20.827Z'
id: FACT-kb-record-dry-run-payload
type: fact
---
