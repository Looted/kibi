---
title: A develop push reproves a directly merged pull request, or reuses a proof of other files
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: develop_push_reuses_directly_merged_pull_request_proof
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
id: FACT-NEG-ci-proof-reuse-direct-merge-VIOLATED
type: fact
---
A develop push that merged a proven pull request directly runs the full proof again, or reuses a pull request proof although the tree or canonical snapshot of the pushed commit differs from the attested one, so develop is either proven twice or not proven at all.