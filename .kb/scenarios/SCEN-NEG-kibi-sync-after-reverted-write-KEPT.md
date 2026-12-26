---
title: A reverted approval is not kept by the next sync
status: active
tags:
  - negative-path
expects: rejection
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:07:11.609Z'
id: SCEN-NEG-kibi-sync-after-reverted-write-KEPT
type: scenario
---
Given an approval that was written and then reverted in the files, when a plain kibi sync runs, then a store that still shows the requirement approved is wrong: the query shows no approver. packages/cli/tests/consumer/store-freshness.test.ts exercises it.