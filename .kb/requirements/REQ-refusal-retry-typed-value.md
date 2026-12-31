---
title: A refused mistyped fact value is retried in the field of its value_type
status: closed
semantic_text: The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4aeb4575c0777b214388dfd19fe49439cea0a439f38c4cd2a7839b7419d6be8a
semantic_inventory:
  - claim_key: CLAIM-219E19373B26AFBD
    claim_text: The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent
    role: normative
    status: modeled
    span:
      start: 0
      end: 321
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-219E19373B26AFBD
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:43:45.673Z'
id: REQ-refusal-retry-typed-value
type: req
required_evidence: tested
---
The retry input of a refused fact write must keep a value that fits the declared value_type in the field of that type and name the other value fields sent as left out, and otherwise must move a mistyped value into the field of a declared int, number, bool or set value_type or set value_type to the kind of the value sent.

## Context

Recorded from fixTypedValueProperties and strayValueFields in packages/cli/src/operations/mutation/strict-fact.ts. The declared types that keep a fitting value are string, int, number, bool and set. The value fields left out are value and each value_* field other than the declared one; the refusal names them. When the declared field is missing or does not fit, under a declared int, number, bool or set type the sent text is parsed when it reads as that type and a placeholder stands there otherwise. The words true and false sent as value_bool become booleans. A value the caller already typed correctly is kept because accuracy comes first.