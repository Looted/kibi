---
fact_kind: property_value
subject_key: kibi.proof.receipts
property_key: current_after_proof_input_change
operator: eq
value_type: bool
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T02:16:56.503Z'
title: A receipt stays current after a proof input changed
value_bool: true
tags:
  - negative-path
id: FACT-NEG-receipt-current-after-input-change
type: fact
---
The receipt still proves the claim although an imported file or a proof step changed after the run.