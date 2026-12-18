---
title: Counts the uncovered added or changed executable lines the merge job lets a pull
status: active
fact_kind: property_value
subject_key: kibi.ci.unit_coverage_gate
property_key: uncovered_added_lines_accepted_in_pull_requests
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-AACD1B3D013020CF
claim_text: The CI unit-coverage merge job must fail a pull request when an added or changed executable line of an instrumented source file is not covered by unit tests
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-17T17:13:30.600Z'
id: FACT-ci-unit-coverage-patch-gate
type: fact
---
Counts the uncovered added or changed executable lines the merge job lets a pull request through; zero means the job fails on every one.
