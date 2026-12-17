---
title: Patch coverage parsing, floor reading and ratchet output
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-17T15:30:46.156Z'
id: TEST-ci-unit-coverage-merge-job-fail
type: test
---
scripts/tests/check-patch-coverage.test.ts runs the check against a real git history and an LCOV report; scripts/tests/coverage-floor.test.ts covers the floor file; scripts/tests/run-unit-coverage-runner.coverage.test.ts checks the floor failure.
