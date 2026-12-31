---
title: A refused mistyped fact value is retried with its declared type kept
status: active
fact_kind: property_value
subject_key: kibi.operation_result
property_key: retry_typed_value
operator: eq
value_type: bool
value_bool: true
claim_text: The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent
claim_key: CLAIM-59590B3DE9801EF6
origin:
  kind: agent
  recorded_at: '2026-12-30T05:48:11.389Z'
id: FACT-PROP-refusal-retry-typed-value-v2
type: fact
---
