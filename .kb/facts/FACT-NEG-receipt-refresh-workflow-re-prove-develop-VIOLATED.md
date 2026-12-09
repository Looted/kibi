---
title: The refresh proposes a file that is not a receipt
status: active
fact_kind: property_value
subject_key: kibi.ci.receipt_refresh
property_key: proposed_files_not_receipts_of_reproved_tests
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T13:52:33.685Z'
id: FACT-NEG-receipt-refresh-workflow-re-prove-develop-VIOLATED
type: fact
---
The refresh pull request carries a file other than a test's receipt, such as a rewritten symbol manifest, or a receipt of a test that was not re-proved.
