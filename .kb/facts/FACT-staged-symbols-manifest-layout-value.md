---
title: kibi.staged_check.symbols_manifest_layout noncanonical_staged_manifests_accepted equals 0
status: active
fact_kind: property_value
subject_key: kibi.staged_check.symbols_manifest_layout
property_key: noncanonical_staged_manifests_accepted
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-E7278A73D0BD3318
claim_text: kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout
text_ref: REQ-kibi-staged-manifest-layout
tags:
  - lane:strict
  - fact:property_value
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-29T14:01:03.664Z'
id: FACT-staged-symbols-manifest-layout-value
type: fact
---
The grounded claim of REQ-kibi-staged-manifest-layout: kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout.