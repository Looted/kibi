---
title: A refused mistyped fact value is retried with its declared type kept
status: open
semantic_text: The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent.
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-12-29T12:43:45.673Z'
  ref: 'Maintainer decision, 2026-12-30, choosing "Keep the declared type" for the statement: "The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent."'
rationale: 'Setting value_type to the kind of the value sent retried value_int "365" as a string and lost the type its field name declares; the maintainer chose to keep the declared type. Earlier reason: Recorded from fixTypedValueProperties and strayValueFields in packages/cli/src/operations/mutation/strict-fact.ts. The declared types that keep a fitting value are string, int, number, bool and set. The value fields left out are value and each value_* field other than the declared one; the refusal names them. When the declared field is missing or does not fit, under a declared int, number, bool or set type the sent text is parsed when it reads as that type and a placeholder stands there otherwise. The words true and false sent as value_bool become booleans. A value the caller already typed correctly is kept because accuracy comes first.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bd2f8feb27ff9aaf3f0f81b50f22dd065ce466c0a47e0399347a702cea808842
semantic_inventory:
  - claim_key: CLAIM-59590B3DE9801EF6
    claim_text: The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent
    role: normative
    status: modeled
    span:
      start: 0
      end: 631
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-59590B3DE9801EF6
id: REQ-refusal-retry-typed-value-v2
type: req
---
The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent.

## Context

Setting value_type to the kind of the value sent retried value_int "365" as a string and lost the type its field name declares; the maintainer chose to keep the declared type. Earlier reason: Recorded from fixTypedValueProperties and strayValueFields in packages/cli/src/operations/mutation/strict-fact.ts. The declared types that keep a fitting value are string, int, number, bool and set. The value fields left out are value and each value_* field other than the declared one; the refusal names them. When the declared field is missing or does not fit, under a declared int, number, bool or set type the sent text is parsed when it reads as that type and a placeholder stands there otherwise. The words true and false sent as value_bool become booleans. A value the caller already typed correctly is kept because accuracy comes first.

## Why this changed

The earlier statement set value_type to the kind of the value sent when no type was declared, which retried value_int "365" as a string and lost the type its field name declares. The maintainer chose to keep the declared type.

## Source

> Maintainer decision, 2026-12-30, choosing "Keep the declared type" for the statement: "The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent under a declared string type or for a generic value field, and without a valid value_type take it from the name of the one value_* field sent and keep the value in that field with the retry marked not ready until the value is of that type, leaving the choice to the caller when several value_* fields are sent."
