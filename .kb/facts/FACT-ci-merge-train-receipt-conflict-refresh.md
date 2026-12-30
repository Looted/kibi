---
title: The merge train resolves and re-proves a receipt-only conflict instead of ejecting
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: receipt_only_conflicts_ejected
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-30T14:40:00.000Z'
claim_key: CLAIM-07787DFADE9DB65A
claim_text: When a pull request conflicts with the base branch only in the proof receipts of test files, the merge train merges the base branch into the pull request keeping the base branch's receipts and has the tests without a current receipt re-proved on that branch, instead of ejecting it
id: FACT-ci-merge-train-receipt-conflict-refresh
type: fact
---
Counts pull requests ejected for a conflict that is only in the proof receipts of test files while a re-prove workflow is set; zero means the base is merged in with its receipts and the stale tests are re-proved, or the pull request waits for the next train.