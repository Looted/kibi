---
title: Derivable values a kb_upsert leaves as sent, stale or missing, instead of deriving
status: active
fact_kind: property_value
subject_key: kibi.upsert.derived_fields
property_key: derivable_values_not_derived
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-317473BA8D18B29E
claim_text: kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them
text_ref: REQ-upsert-fills-derived-fields
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-upsert-fills-derived-fields
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:34.827Z'
id: FACT-PROP-upsert-derivable-values-derived
type: fact
---
