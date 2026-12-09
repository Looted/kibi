---
title: No test whose receipt expires inside the window is left out
status: active
fact_kind: property_value
subject_key: kibi.cli.prove_expiring_within
property_key: tests_with_receipt_expiring_in_window_not_selected
operator: eq
value_type: int
value_int: 0
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
claim_key: CLAIM-8EE7BB7675FFC578
claim_text: kibi prove --expiring-within <hours> must select every test whose passing receipt will have expired that many hours from now.
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:05.995Z'
id: FACT-kibi-prove-expiring-within-hours-select
type: fact
---
Counts the selected tests that would lack a current passing receipt at the shifted clock but that `kibi prove --expiring-within <hours>` does not select; zero means every such test is selected.
