---
title: The replay-base report covers each test that verifies a current firm requirement and changed together with the code it covers
status: active
fact_kind: property_value
subject_key: kibi.proof_replay_base
property_key: reported_test_selection
operator: eq
value_type: set
value_set:
  - verifies_current_firm_requirement
  - source_changed_in_range
  - covered_code_changed_in_range
origin:
  kind: agent
  recorded_at: '2026-12-17T11:20:45.056Z'
claim_key: CLAIM-E3F2CEA0DD5CCD19
claim_text: Kibi proof replay-base must report, for each test that verifies a current firm requirement and whose source changed in a revision range together with the code its receipts cover, whether that test as it was at the base revision passes against the code at the head revision
id: FACT-kibi-proof-replay-base-reported-test-selection
type: fact
---
