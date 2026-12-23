---
status: active
subject_key: kibi.adr_evidence
fact_kind: property_value
title: The default floor of an ADR follows its firmness
property_key: default_floor_of_adr_without_required_evidence
operator: eq
value_type: set
value_set:
  - firm:tested
  - not_firm:unverified
claim_key: CLAIM-D7956FEA59DD097D
claim_text: An ADR without required_evidence must default to tested when it is firm and to unverified otherwise
origin:
  kind: agent
  recorded_at: '2026-12-23T08:23:27.246Z'
id: FACT-kibi-adr-default-floor
type: fact
---
The default floor of an ADR follows its firmness.