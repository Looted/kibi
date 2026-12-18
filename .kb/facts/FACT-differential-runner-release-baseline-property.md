---
title: Counts the runs that compare against something other than the last published rel
status: active
fact_kind: property_value
subject_key: kibi.ci.differential_gate
property_key: comparisons_against_unpublished_baselines
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-4DE1B5399392BE8E
claim_text: The differential runner must compare this checkout with the packages the last release published, as npm serves them under the latest dist-tag
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T15:24:59.850Z'
id: FACT-differential-runner-release-baseline-property
type: fact
---
Counts the runs that compare against something other than the last published release; zero means none do.
