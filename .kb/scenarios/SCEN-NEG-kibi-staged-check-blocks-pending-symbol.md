---
title: A commit with a pending planned symbol is refused by the staged check
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T17:13:50.340Z'
id: SCEN-NEG-kibi-staged-check-blocks-pending-symbol
type: scenario
---
Given a consumer workspace whose staged knowledge records a planned symbol for a declaration that does not exist yet, when kibi check --staged judges the commit, then it refuses it: it exits 1 and reports pending_symbol_unresolved.

This is the failure side of the pending block. packages/cli/tests/consumer/durable-pending-symbol-link.test.ts "is refused without planned, then held by the staged check until the code is synced" exercises it.
