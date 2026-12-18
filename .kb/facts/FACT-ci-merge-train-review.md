---
title: The merge train boards no pull request without a passing review of its current head
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_without_a_passing_review_of_their_current_head
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:44:09.864Z'
claim_key: CLAIM-974AED10108DDA5F
claim_text: When review is required, the merge train boards a pull request, other than a receipt refresh, only when a repository owner, member or collaborator recorded a passing review of its current head, or of an earlier head whose later commits only merge the base branch or refresh test receipts
id: FACT-ci-merge-train-review
type: fact
---
Counts pull requests the merge train boards when review is required although no repository owner, member or collaborator recorded a passing review of their current head, or of an earlier head whose later commits are anything but merges of the base branch and test receipt refreshes, or a newer review asked for changes; zero means it boards none.