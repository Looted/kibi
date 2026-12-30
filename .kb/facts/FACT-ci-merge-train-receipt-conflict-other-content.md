---
title: The merge train ejects a conflict in any content other than proof receipts
status: active
fact_kind: property_value
subject_key: kibi.ci.merge_train
property_key: other_content_conflicts_resolved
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
claim_key: CLAIM-152872A28BDD1A38
claim_text: a conflict in any other content still ejects it
id: FACT-ci-merge-train-receipt-conflict-other-content
type: fact
---
Counts pull requests the merge train keeps or resolves although they conflict in content other than the proof receipts of test files; zero means every such conflict still ejects.