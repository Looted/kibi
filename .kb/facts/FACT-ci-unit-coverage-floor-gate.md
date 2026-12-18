---
title: Counts the merged runs below the stored floor that the unit-coverage run accepts
status: active
fact_kind: property_value
subject_key: kibi.ci.unit_coverage_floor
property_key: merged_line_coverage_below_floor_accepted
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-9D7417EB8EAC63AC
claim_text: The unit-coverage run must fail when the merged unit line coverage is below the floor stored in scripts/coverage-floor.json, and must report how far coverage is from 100%
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-17T17:13:33.280Z'
id: FACT-ci-unit-coverage-floor-gate
type: fact
---
Counts the merged runs below the stored floor that the unit-coverage run accepts; zero means it fails on every one.
