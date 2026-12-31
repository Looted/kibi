---
fact_kind: property_value
subject_key: kibi.test_plan
property_key: contradicted_expectations
operator: eq
value_type: int
status: active
origin:
  kind: agent
  recorded_at: '2026-12-30T23:16:22.196Z'
title: A plan contradicts no requirement
value_int: 0
claim_key: CLAIM-840B2EF3E28414FC
claim_text: A derived test plan must not expect success of a case that a current requirement refuses, nor expect both success and refusal of the same action under the same assumed facts
id: FACT-test-plan-contradicted-expectations
type: fact
---
Counts expectations in a derived test plan that a current requirement contradicts: a success of a refused case, or both success and refusal of one action under the same assumed facts.