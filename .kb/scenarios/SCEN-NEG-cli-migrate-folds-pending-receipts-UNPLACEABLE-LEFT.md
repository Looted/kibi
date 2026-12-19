---
title: A receipt migrate cannot read or place is left for recovery diagnostics
status: active
expects: rejection
tags:
  - negative-path
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-19T07:08:01.015Z'
id: SCEN-NEG-cli-migrate-folds-pending-receipts-UNPLACEABLE-LEFT
type: scenario
---
Given a pending-source receipt that is unreadable, names no path, or already carries the name of its path, when the operator runs `kibi migrate`, the receipt is not folded or renamed and stays for the recovery diagnostics.

packages/cli/tests/operations/consolidate-pending-source-receipts.test.ts exercises it.