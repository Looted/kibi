---
fact_kind: property_value
subject_key: kibi.proof.receipts
property_key: current_after_proof_input_change
operator: eq
value_type: bool
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T02:16:51.955Z'
title: A changed proof input leaves no current receipt
value_bool: false
claim_key: CLAIM-03EA16A1F82E2BEC
claim_text: A proof receipt must go stale when the proof steps of its test change, or when a workspace file changes that the code loaded by its contract imports or names by a literal path
id: FACT-receipt-stale-on-input-change
type: fact
---
Whether a receipt still counts as current after a proof step of its test, or a file its contract code imports or names by a literal path, changed.