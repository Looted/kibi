---
title: Migrating a workspace with a stale pending-source receipt folds it into the current receipt
status: active
tags:
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-19T06:58:30.347Z'
id: SCEN-cli-migrate-folds-pending-receipts
type: scenario
expects: success
---
Given a workspace whose legacy storage move left a pending-source receipt under a stale file name, when the operator runs `kibi migrate`, the receipt is folded into the receipt named after the current path and the stray file is gone, so `kibi sync` no longer reads the old hash.

## Context
Source: commit 8fd7c68ca, which added the `pending_source_receipts_fold` migration action. Reason not stated by a requester.