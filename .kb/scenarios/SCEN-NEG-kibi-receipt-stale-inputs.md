---
title: A receipt does not stay current after a proof input changes
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T02:17:03.192Z'
id: SCEN-NEG-kibi-receipt-stale-inputs
type: scenario
---
Given a passing receipt, when an imported file or a proof step changes, then the receipt is not accepted as current.