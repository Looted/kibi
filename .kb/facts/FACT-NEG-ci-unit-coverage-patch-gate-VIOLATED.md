---
title: 'A pull request adds an executable line that no unit test runs and the '
status: active
fact_kind: property_value
subject_key: kibi.ci.unit_coverage_gate
property_key: uncovered_added_lines_accepted_in_pull_requests
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:14:05.941Z'
id: FACT-NEG-ci-unit-coverage-patch-gate-VIOLATED
type: fact
---
A pull request adds an executable line that no unit test runs and the merge job still passes.
