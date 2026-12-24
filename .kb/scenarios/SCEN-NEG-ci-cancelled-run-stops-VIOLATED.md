---
title: A condition that survives cancellation is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-24T13:48:36.003Z'
id: SCEN-NEG-ci-cancelled-run-stops-VIOLATED
type: scenario
---
A job or step other than a required aggregate check has a condition that can still hold after cancellation, such as always() or cancelled(). The contract test in scripts/tests/required-checks-workflow-contract.test.ts reports that job, so it cannot land.