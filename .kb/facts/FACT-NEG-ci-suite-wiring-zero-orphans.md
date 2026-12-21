---
title: One or more repository test files lack an automatic pull-request CI owner
status: active
fact_kind: property_value
subject_key: ci.suite_wiring
property_key: orphaned_repository_test_suites
operator: gt
value_type: int
value_int: 0
tags:
  - negative-path
  - ci
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval in /grill-me Answer 10 (2026-12-21): Wire all 26 Prolog .plt suites without retries + zero-orphan-test CI check + Node 22/24 & Windows CI matrix legs.'
  recorded_at: '2026-12-21T19:01:04.127Z'
id: FACT-NEG-ci-suite-wiring-zero-orphans
type: fact
---
Counterfactual negative-path state in which at least one unit, end-to-end, or Prolog test file lacks an automatic pull-request CI owner.