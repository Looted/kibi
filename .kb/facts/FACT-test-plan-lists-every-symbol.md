---
title: The plan lists every linked symbol
status: active
fact_kind: property_value
subject_key: kibi.test_plan
property_key: linked_symbols_missing_from_test_plan
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-1E08EEF9F2723B14
claim_text: A derived test plan must list every production symbol linked to its requirement or ADR
origin:
  kind: agent
  recorded_at: '2026-12-23T23:51:17.607Z'
id: FACT-test-plan-lists-every-symbol
type: fact
---
Counts production symbols linked to the requirement (implements) or ADR (constrained_by) that the derived plan leaves out of the symbols a test must not mock; zero means the list has no gaps.