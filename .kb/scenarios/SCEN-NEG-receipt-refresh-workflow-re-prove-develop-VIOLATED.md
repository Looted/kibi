---
title: A failed proof or a stray file is proposed
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T13:52:37.177Z'
id: SCEN-NEG-receipt-refresh-workflow-re-prove-develop-VIOLATED
type: scenario
---
The refresh commits and proposes receipts although the proof run failed, or its pull request carries a file that is not a test's receipt, or the age limit is changed to avoid a red gate.

This is the failure side the workflow must not produce; scripts/tests/receipt-refresh.test.ts and scripts/tests/receipt-refresh-workflow-contract.test.ts check it.
