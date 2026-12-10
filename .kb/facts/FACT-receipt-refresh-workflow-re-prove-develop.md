---
title: Only receipt files of re-proved tests are proposed
status: active
fact_kind: property_value
subject_key: kibi.ci.receipt_refresh
property_key: proposed_files_not_receipts_of_reproved_tests
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
claim_key: CLAIM-5238AAA2F43C4D84
claim_text: The receipt-refresh workflow must re-prove develop's tests whose receipts expire within 48 hours and propose only their refreshed receipt files in a pull request, without relaxing the receipt age limit.
origin:
  kind: agent
  recorded_at: '2026-12-09T13:52:31.161Z'
id: FACT-receipt-refresh-workflow-re-prove-develop
type: fact
---
Counts the files the receipt-refresh pull request changes that are not the receipt file of a test the run re-proved; zero means it proposes receipts and nothing else.
