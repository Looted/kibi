---
title: A receipt migrate cannot read or place is folded anyway
status: active
fact_kind: property_value
subject_key: kibi.migration.pending_receipts
property_key: migrate_folds_stale_pending_source_receipts
operator: neq
value_type: bool
value_bool: true
tags:
  - negative-path
  - migration
origin:
  kind: agent
  recorded_at: '2026-12-19T07:09:20.782Z'
id: FACT-NEG-cli-migrate-folds-pending-receipts-UNPLACEABLE
type: fact
---
The failure side of the folding rule: a receipt that is unreadable or names no path cannot be folded without losing it, so migrate leaves it for the recovery diagnostics.