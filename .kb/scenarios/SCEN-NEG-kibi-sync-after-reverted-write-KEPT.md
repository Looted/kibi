---
title: A reverted approval is not kept by the next sync
status: active
tags:
  - negative-path
expects: rejection
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T02:32:58.537Z'
id: SCEN-NEG-kibi-sync-after-reverted-write-KEPT
type: scenario
---
Given an approval that was written and then reverted in the files, when a plain kibi sync runs, then a store that still shows the requirement approved is wrong: the query shows no approver. packages/cli/tests/consumer/store-freshness.test.ts exercises it.