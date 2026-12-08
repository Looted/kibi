---
title: Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands
status: active
text_ref: REQ-kibi-packages-published-under-getkibi-npm
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-kibi-packages-published-under-getkibi-npm
fact_kind: property_value
subject_key: kibi.npm.package_scope
property_key: legacy_names_get_forwarding_release
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-99C706E68BE50B67
claim_text: Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands
origin:
  kind: agent
  recorded_at: '2026-12-08T18:28:21.790Z'
id: FACT-kibi-npm-scope-legacy-forwarding-release
type: fact
---
