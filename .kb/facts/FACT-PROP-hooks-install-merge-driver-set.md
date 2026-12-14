---
title: Routed checkouts whose merge.kibi.driver is still unset after kibi hooks install
status: active
fact_kind: property_value
subject_key: kibi.hooks_install.merge_driver
property_key: routed_checkouts_left_without_driver
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-78E01C124B64322F
claim_text: When .gitattributes routes Kibi manifests to merge=kibi and merge.kibi.driver is unset, kibi hooks install must set it to the project-local kibi merge-driver command
text_ref: REQ-hooks-install-sets-merge-driver
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-hooks-install-sets-merge-driver
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:33.870Z'
id: FACT-PROP-hooks-install-merge-driver-set
type: fact
---
