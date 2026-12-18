---
title: CI unit coverage gate
status: active
fact_kind: subject
subject_key: kibi.ci.unit_coverage_gate
canonical_key: kibi.ci.unit_coverage_gate
text_ref: scripts/check-patch-coverage.ts
origin:
  kind: agent
  recorded_at: '2026-12-17T15:37:07.433Z'
id: FACT-ci-unit-coverage-gate-subject
type: fact
---
The checks the unit-coverage merge job applies to the merged LCOV report: the repository line-coverage floor and the per-pull-request patch coverage. It is separate from the shards that produce the report.
