---
title: Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:54:12.345Z'
rationale: Comparing with the compiled store made every later incremental sync fail once an uncommitted receipt was discarded while status reported fresh, and committed history is what receipts must not rewrite.
semantic_text: Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 007dd77f6727631bd97268a02e442e88d8e20047838213f6a6ed9b6a6a7a7b23
semantic_inventory:
  - claim_key: CLAIM-6A0BD0731DFD12BE
    claim_text: Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file
    role: normative
    status: modeled
    span:
      start: 0
      end: 159
    subjects:
      - kibi.sync.quarantine
      - kibi.proof.receipts
logic_claims:
  - CLAIM-6A0BD0731DFD12BE
id: REQ-sync-quarantine-test-source-whose-proof
type: req
pair_reviews: []
required_evidence: tested
approved_by: maintainer
---
Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file.

## Context

Comparing with the compiled store made every later incremental sync fail once an uncommitted receipt was discarded while status reported fresh, and committed history is what receipts must not rewrite.
