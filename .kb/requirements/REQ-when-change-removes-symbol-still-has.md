---
title: The staged check names the command that removes a dead review receipt
status: closed
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-30T23:04:50.136Z'
rationale: A receipt left behind by removed code is read by nothing, so it piles up unless the check says which file to remove.
semantic_text: When a change removes a symbol that still has a firm-edit receipt or a sibling verdict, the staged check must name the command that removes that file, without blocking.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 08de473f7fc5523afa8c0706c8e282be873c680c92b1e0de61fadf6a4711a875
semantic_inventory:
  - claim_key: CLAIM-E6BB591CA2B364E3
    claim_text: When a change removes a symbol that still has a firm-edit receipt or a sibling verdict, the staged check must name the command that removes that file, without blocking
    role: condition
    status: modeled
    span:
      start: 0
      end: 167
    subjects:
      - kibi.review_receipts.removed_code
logic_claims:
  - CLAIM-E6BB591CA2B364E3
id: REQ-when-change-removes-symbol-still-has
type: req
required_evidence: tested
tags:
  - historical-status:superseded
---
When a change removes a symbol that still has a firm-edit receipt or a sibling verdict, the staged check must name the command that removes that file, without blocking.

## Context

A receipt left behind by removed code is read by nothing, so it piles up unless the check says which file to remove.
