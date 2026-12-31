---
title: The staged check blocks a commit while a symbol record is pending
status: open
tags:
  - cli
  - check
  - traceability
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-29T12:39:34.000Z'
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve this rule" for the statement: "The staged check must block a commit while a symbol record in its staged knowledge is still pending."'
firmness: default
semantic_text: The staged check must block a commit while a symbol record in its staged knowledge is still pending.
semantic_clauses:
  - The staged check must block a commit while a symbol record in its staged knowledge is still pending
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 36cf5a843b72947b430ab548b07e7b79b059ffa7cd9c85816ebea3c8344497bb
semantic_inventory:
  - claim_key: CLAIM-CD7E6F4DFB5EA2E3
    claim_text: The staged check must block a commit while a symbol record in its staged knowledge is still pending
    role: normative
    status: modeled
    span:
      start: 0
      end: 99
logic_claims:
  - CLAIM-CD7E6F4DFB5EA2E3
id: REQ-kibi-staged-check-blocks-pending-symbol
type: req
required_evidence: tested
---
The staged check must block a commit while a symbol record in its staged knowledge is still pending.

## Context

A requirement may be recorded before its code with a planned symbol link, which is kept as a symbol record with status pending. `kibi check --staged` reports every such record in the staged knowledge as a blocking pending_symbol_unresolved diagnostic, whether or not the commit touches its source file. It came with the durable planned symbol links change. Reason not stated.
