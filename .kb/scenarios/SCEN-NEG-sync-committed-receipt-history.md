---
title: Rewritten committed receipts must not be compiled
status: active
tags:
  - negative-path
  - sync
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:53.346Z'
expects: rejection
id: SCEN-NEG-sync-committed-receipt-history
type: scenario
---
Given a sync that compiles a test whose committed receipt history was rewritten, when kibi sync runs, the result is rejected: the source has to be quarantined.