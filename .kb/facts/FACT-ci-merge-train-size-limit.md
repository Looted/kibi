---
title: The merge train boards no pull request over the size limit without the override label
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: pull_requests_boarded_over_the_size_limit_without_override
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T14:44:26.294Z'
claim_key: CLAIM-CBB12576683EDA16
claim_text: When size limits are set, the merge train boards no pull request, other than a release pull request or a receipt refresh, that changes more lines or files than they allow, not counting generated and mechanical paths, unless it carries the size-override label
id: FACT-ci-merge-train-size-limit
type: fact
---
Counts pull requests the merge train boards when size limits are set although their changed lines or files, not counting the excluded paths, exceed a limit and they carry no override label and are neither a release pull request nor a receipt refresh; zero means it boards none.