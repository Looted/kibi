---
title: The merge train boards no feature pull request during a release freeze
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_during_release_freeze_that_are_not_release_work
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:43:46.059Z'
claim_key: CLAIM-89C1F14735CD4D22
claim_text: The merge train boards no pull request that is not release work, a release pull request or a receipt refresh from the lead time before an announced release freeze until the freeze ends
id: FACT-ci-merge-train-release-freeze
type: fact
---
Counts pull requests the merge train boards although they are not release work, a release pull request or a receipt refresh, and board between the lead time before an announced release freeze and its end, or while the freeze file cannot be read; zero means it boards none.