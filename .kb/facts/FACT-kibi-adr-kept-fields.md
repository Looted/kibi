---
status: active
subject_key: kibi.adr_evidence
fact_kind: property_value
title: Sync and upsert keep the fields an ADR is graded from
property_key: adr_fields_kept_through_sync_and_upsert
operator: includes
value_type: set
value_set:
  - claim_fields
  - exemption_fields
  - required_evidence
  - traceability_links
claim_key: CLAIM-8DB6586A9EFBC908
claim_text: Kibi must keep the claim fields, the exemption fields, required_evidence and the traceability links of an ADR through sync and upsert
origin:
  kind: agent
  recorded_at: '2026-12-23T08:23:37.862Z'
id: FACT-kibi-adr-kept-fields
type: fact
---
Sync and upsert keep the fields an ADR is graded from.