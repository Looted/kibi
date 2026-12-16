---
title: The commit gate and kb_review_firm_edit hash a reviewed symbol through one function
status: open
priority: must
required_evidence: tested
tags:
  - firmness
  - check
origin:
  kind: agent
  ref: 'Review of the comment-only firm-edit change: the gate comparison and the receipt hash must come from one function. Approved by the owner on 2026-12-16: Approve both.'
  approved_by: maintainer
  recorded_at: '2026-12-16T16:35:27.731Z'
rationale: The gate and the review each hashed the symbol on their own, so a rule added to one (such as skipping plain line comments) could leave the other asking for a receipt the gate never needed, or refusing the one the gate asked for.
semantic_text: The firm-edit gate and kb_review_firm_edit shall compute the code they compare and the hash a keeps receipt records through one shared function, so that the review accepts a receipt the gate asks for and does not ask for an edit the gate skips.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d9e3bd05611f1c276c23908b7987e0e92f08d6a15acb729c32e57df6375bc7be
semantic_inventory:
  - claim_key: CLAIM-FABB90A6B842B8A2
    claim_text: The firm-edit gate and kb_review_firm_edit shall compute the code they compare and the hash a keeps receipt records through one shared function, so that the review accepts a receipt the gate asks for and does not ask for an edit the gate skips
    role: normative
    status: modeled
    span:
      start: 0
      end: 243
logic_claims:
  - CLAIM-FABB90A6B842B8A2
id: REQ-kibi-firm-edit-gate-and-review-share-code-hash
type: req
---
The firm-edit gate and kb_review_firm_edit shall compute the code they compare and the hash a keeps receipt records through one shared function, so that the review accepts a receipt the gate asks for and does not ask for an edit the gate skips.

## Context

The gate and the review each hashed the symbol on their own, so a rule added to one, such as skipping plain line comments, could leave the other asking for a receipt the gate never needed or refusing the one the gate asked for.

## Source

> Review of the comment-only firm-edit change: the gate comparison and the receipt hash must come from one function. Approved by the owner on 2026-12-16: Approve both.
