---
title: A receipt goes stale when what its code imports changes
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T23:17:43.416Z'
id: SCEN-kibi-receipt-stale-inputs
type: scenario
---
Given a passing receipt of a test whose proved code imports another file, when that file or the test's proof steps change, then the receipt is stale until the test is proved again.