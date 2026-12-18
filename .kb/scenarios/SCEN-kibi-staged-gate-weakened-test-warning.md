---
title: The pre-commit gate warns about a weakened test and still lets the commit through
status: active
origin:
  kind: agent
  recorded_at: '2026-12-17T17:44:29.050Z'
text_ref: Given a staged commit that drops an assertion from the test of a firm requirement together with a change to the code it covers, and the old test fails on the staged code, when kibi check --staged runs as the pre-commit hook, then it prints a warning that names the test, the requirement and the lost assertion, lists the warning as a non-blocking advisory in its JSON output, the exit code stays zero and the commit is made.
id: SCEN-kibi-staged-gate-weakened-test-warning
type: scenario
---
Given a staged commit that drops an assertion from the test of a firm requirement together with a change to the code it covers, and the old test fails on the staged code, when kibi check --staged runs as the pre-commit hook, then it prints a warning that names the test, the requirement and the lost assertion, lists the warning as a non-blocking advisory in its JSON output, the exit code stays zero and the commit is made.

packages/cli/tests/consumer/staged-weakening-warning.test.ts drives the built binary as `kibi check --staged` and as a real git pre-commit hook in a fixture repository.