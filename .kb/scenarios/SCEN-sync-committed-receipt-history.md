---
title: Sync quarantines a test whose committed receipts were rewritten
status: active
tags:
  - sync
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:44.469Z'
expects: success
id: SCEN-sync-committed-receipt-history
type: scenario
---
Given a test whose proof receipts are committed, when its file changes, reorders or drops a committed receipt without leaving one at least as new and kibi sync runs, the source is quarantined as PROOF_RECEIPT_HISTORY_REWRITTEN while every other source compiles.