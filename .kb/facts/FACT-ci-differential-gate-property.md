---
title: Counts the unexplained differences or unmet assertions the differential job lets a pull request through
status: active
fact_kind: property_value
subject_key: kibi.ci.differential_gate
property_key: unexplained_differences_accepted_in_pull_requests
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-58A8833B0AAB3E73
claim_text: The CI differential job must fail a pull request when a hunt-corpus scenario's normalized output differs between the last published release and this checkout without a pending changeset or a changelog entry newer than that release declaring that scenario, when a declared scenario does not differ, or when this checkout does not show the fixed behaviour the scenario asserts
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T15:00:53.156Z'
id: FACT-ci-differential-gate-property
type: fact
---
Counts the scenario differences from the last release that no changeset declares, plus declarations that hide nothing and assertions the branch does not meet, which the differential job lets a pull request through; zero means the job fails on every one.
