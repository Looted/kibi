---
title: A receipt goes stale when what its proof depends on changes
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  recorded_at: '2026-12-31T02:16:47.233Z'
  approved_by: Piotr
  ref: 'Decision card answered by Piotr, 2026-12-31 08:54Z, choosing "Approve the rule" for the statement: "A proof receipt must go stale when the proof steps of its test change, or when a workspace file changes that the code loaded by its contract imports or names by a literal path."'
rationale: A receipt that stays current after an imported file or a proof step changed reports a claim as proven on code, or by a run, that no longer exists.
semantic_text: A proof receipt must go stale when the proof steps of its test change, or when a workspace file changes that the code loaded by its contract imports or names by a literal path.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 87beb1e426355cb20466274521fb053f9dbfd556212a724a80d92e27a9766923
semantic_inventory:
  - claim_key: CLAIM-03EA16A1F82E2BEC
    claim_text: A proof receipt must go stale when the proof steps of its test change, or when a workspace file changes that the code loaded by its contract imports or names by a literal path
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
logic_claims:
  - CLAIM-03EA16A1F82E2BEC
id: REQ-kibi-receipt-stale-on-input-change
type: req
---
A proof receipt must go stale when the proof steps of its test change, or when a workspace file changes that the code loaded by its contract imports or names by a literal path.

## Context

A receipt that stays current after an imported file or a proof step changed reports a claim as proven on code, or by a run, that no longer exists.
