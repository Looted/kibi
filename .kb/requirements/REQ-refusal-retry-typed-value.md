---
title: A refused mistyped fact value is retried in the field of its value_type
status: open
semantic_text: The retry input of a refused fact write must move a mistyped value into the field of its declared int, number, bool or set value_type, or without such a declared type set value_type to the kind of the value sent.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d56beb5718101491a11152e3639e37c705851b215a47771f233cdda110cb8d29
semantic_inventory:
  - claim_key: CLAIM-DBEDE01854EB72E5
    claim_text: The retry input of a refused fact write must move a mistyped value into the field of its declared int, number, bool or set value_type, or without such a declared type set value_type to the kind of the value sent
    role: normative
    status: modeled
    span:
      start: 0
      end: 211
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-DBEDE01854EB72E5
origin:
  kind: agent
  recorded_at: '2026-12-29T12:43:45.673Z'
id: REQ-refusal-retry-typed-value
type: req
---
The retry input of a refused fact write must move a mistyped value into the field of its declared int, number, bool or set value_type, or without such a declared type set value_type to the kind of the value sent.

## Context

Recorded from fixTypedValueProperties in packages/cli/src/operations/mutation/strict-fact.ts. Under a declared int, number, bool or set type the sent text is parsed when it reads as that type and a placeholder stands there otherwise. The words true and false sent as value_bool become booleans. Reason not stated.