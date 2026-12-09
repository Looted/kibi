---
title: A develop push reuses a directly merged pull request's proof only for its attested tree and snapshot
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: develop_push_reuses_directly_merged_pull_request_proof
operator: eq
value_type: bool
value_bool: true
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-08T23:59:00.000Z'
claim_key: CLAIM-D1C96765F99F18F7
claim_text: A develop push that merges a directly merged pull request reuses that pull request's proof only when the attested tree and canonical snapshot equal the pushed commit's
id: FACT-ci-proof-reuse-direct-merge
type: fact
---
True when a develop push whose commit merges a pull request head onto the previous develop tip skips the full proof and reuses that pull request's successful proof, and does so only when the proof's attestation names that head, records the pushed commit's git tree, and holds the same canonical Kibi snapshot as the pushed commit.