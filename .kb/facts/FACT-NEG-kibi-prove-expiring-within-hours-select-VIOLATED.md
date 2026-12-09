---
title: A test whose receipt expires inside the window is not selected
status: active
fact_kind: property_value
subject_key: kibi.cli.prove_expiring_within
property_key: tests_with_receipt_expiring_in_window_not_selected
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T13:51:08.030Z'
id: FACT-NEG-kibi-prove-expiring-within-hours-select-VIOLATED
type: fact
---
One selected test has a passing receipt that ages out within the window, and `--expiring-within` leaves it out.
