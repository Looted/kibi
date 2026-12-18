---
title: Merged line coverage is below the floor in scripts/coverage-floor.json
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:14:31.924Z'
id: SCEN-NEG-ci-unit-coverage-floor-gate-VIOLATED
type: scenario
---
Merged line coverage is below the floor in scripts/coverage-floor.json and the unit-coverage run still passes. This is the failure side the check must not produce; the unit tests for it cover this case.
