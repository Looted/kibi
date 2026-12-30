---
title: A conflict only in proof receipts is resolved and re-proved, not ejected
status: open
priority: should
required_evidence: tested
tags:
  - ci
  - proof
semantic_text: When a pull request conflicts with the base branch only in the proof receipts of test files, the merge train merges the base branch into the pull request keeping the base branch's receipts and has the tests without a current receipt re-proved on that branch, instead of ejecting it; a conflict in any other content still ejects it.
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-30, answering "Yes" to: "Should the train fix receipt-only conflicts itself? It would take develop''s receipts and redo the proofs, instead of dropping the PR."'
  approved_by: maintainer
  recorded_at: '2026-12-30T14:20:00.000Z'
rationale: Re-proving rewrites the receipts in .kb/tests, and many pull requests share the same test files, so each landing put the next reviewed pull request in conflict and ejected it, costing a new round of CI and proof for content nobody wrote by hand. Receipts are derived from proofs, so taking the base branch's and re-proving loses nothing; any other conflict is content a person must reconcile.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f12b9b5cf0ff83a7928e4ba1261c3320e96ae8da9d66512debd1a824ea9c8989
semantic_inventory:
  - claim_key: CLAIM-07787DFADE9DB65A
    claim_text: When a pull request conflicts with the base branch only in the proof receipts of test files, the merge train merges the base branch into the pull request keeping the base branch's receipts and has the tests without a current receipt re-proved on that branch, instead of ejecting it
    role: condition
    status: modeled
    span:
      start: 0
      end: 281
  - claim_key: CLAIM-152872A28BDD1A38
    claim_text: a conflict in any other content still ejects it
    role: descriptive
    status: modeled
    span:
      start: 283
      end: 330
logic_claims:
  - CLAIM-07787DFADE9DB65A
  - CLAIM-152872A28BDD1A38
id: REQ-ci-merge-train-receipt-conflict-refresh
type: req
---
When a pull request conflicts with the base branch only in the proof receipts of test files, the merge train merges the base branch into the pull request keeping the base branch's receipts and has the tests without a current receipt re-proved on that branch, instead of ejecting it; a conflict in any other content still ejects it.

## Context

Re-proving rewrites the receipts in .kb/tests, and many pull requests share the same test files, so each landing put the next reviewed pull request in conflict and ejected it, costing a new round of CI and proof for content nobody wrote by hand. Receipts are derived from proofs, so taking the base branch's and re-proving loses nothing; any other conflict is content a person must reconcile.

## Source

> Maintainer decision, 2026-12-30, answering "Yes" to: "Should the train fix receipt-only conflicts itself? It would take develop's receipts and redo the proofs, instead of dropping the PR."
