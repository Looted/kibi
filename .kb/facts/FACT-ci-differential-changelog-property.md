---
title: Counts the declarations the differential job reads from changelog sections the published release already has
status: active
fact_kind: property_value
subject_key: kibi.ci.differential_gate
property_key: declarations_read_from_stale_changelog_sections
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-F9A16E4EC4113BFB
claim_text: The CI differential job must read a scenario's declaration from the changelog sections of each package whose version is newer than that package's published version, and from no older section
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-19T00:14:32.506Z'
id: FACT-ci-differential-changelog-property
type: fact
---
Counts the declarations the differential job reads from a changelog section that is not newer than the package's published version; zero means only the sections the last release lacks count.
