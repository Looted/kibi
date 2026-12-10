---
title: The merge train merges no pull request directly unless its head contains the base tip, its required checks passed and no train checks are configured
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_merged_directly_without_up_to_date_passing_head
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
claim_key: CLAIM-C8DE3D8A9E7A6E9C
claim_text: The merge train merges a lone admitted pull request directly, without a train, only when its head contains the base tip, its required checks passed on that head, and no train checks are configured
id: FACT-ci-merge-train-direct-merge
type: fact
---
Counts pull requests the merge train merges without a train although more than one pull request was admitted, its head lacks the base tip, its required checks have not passed on that head, or train checks are configured; zero means it merges only a lone, up-to-date, passing pull request directly and assembles a train otherwise.