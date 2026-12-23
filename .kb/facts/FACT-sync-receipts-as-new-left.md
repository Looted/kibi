---
status: active
fact_kind: property_value
subject_key: kibi.sync.quarantine
property_key: receipts_as_new_left_to_remove_a_committed_receipt
value_type: int
origin:
  kind: agent
  recorded_at: '2026-12-23T04:32:28.011Z'
claim_key: CLAIM-6A0BD0731DFD12BE
claim_text: Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file
text_ref: .kb/requirements/REQ-sync-quarantine-test-source-whose-proof.md
title: Sync must quarantine a test source whose proof receipts in the last commit were changed, reordered, or removed with no receipt at least as new left in the file
tags:
  - strict-modeling
  - sync
  - proof
operator: gte
value_int: 1
canonical_key: kibi.sync.quarantine:receipts_as_new_left_to_remove_a_committed_receipt:gte:1
id: FACT-sync-receipts-as-new-left
type: fact
---
