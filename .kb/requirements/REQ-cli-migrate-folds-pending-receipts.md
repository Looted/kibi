---
title: kibi migrate folds stale pending-source receipts
status: open
priority: must
required_evidence: tested
semantic_text: kibi migrate folds pending-source receipts that a legacy storage move left under a stale file name into the current receipt.
rationale: A stray receipt keeps the old bytes' hash, so the next kibi sync refuses the file as PENDING_SOURCE_HASH_DRIFT until migrate folds it into the current receipt.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 629ca667e06dd251a2592e425597398915441a45d1650bb7e9959595d60b6245
semantic_inventory:
  - claim_key: CLAIM-B0492CBE1F28FF14
    claim_text: kibi migrate folds pending-source receipts that a legacy storage move left under a stale file name into the current receipt
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 123
logic_claims:
  - CLAIM-B0492CBE1F28FF14
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-19T06:55:38.457Z'
id: REQ-cli-migrate-folds-pending-receipts
type: req
---
kibi migrate folds pending-source receipts that a legacy storage move left under a stale file name into the current receipt.

## Context

A stray receipt keeps the old bytes' hash, so the next kibi sync refuses the file as PENDING_SOURCE_HASH_DRIFT until migrate folds it into the current receipt.
