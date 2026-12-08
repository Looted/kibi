---
status: active
fact_kind: property_value
subject_key: kibi.npm.package_scope
property_key: unscoped_names_without_forwarding_release
operator: eq
value_type: int
title: Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands
text_ref: REQ-kibi-packages-published-under-getkibi-npm
value_int: 0
claim_key: CLAIM-99C706E68BE50B67
claim_text: Every package published earlier under an unscoped kibi-* name gets a deprecated forwarding release, inside the version range of its last unscoped release, that depends on the matching @getkibi package and re-exports its modules, types and commands
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-kibi-packages-published-under-getkibi-npm
origin:
  kind: agent
  recorded_at: '2026-12-08T19:37:21.724Z'
id: FACT-kibi-npm-scope-legacy-forwarding-release
type: fact
---
