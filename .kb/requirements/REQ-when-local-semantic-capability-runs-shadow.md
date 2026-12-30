---
title: When a local-semantic capability runs in shadow mode and the shadow log is enabled, Kibi must log…
status: open
firmness: firm
origin:
  kind: human
  ref: Swap to v7.1 and log shadow
  recorded_at: '2026-12-29T20:36:58.209Z'
rationale: 'So real use shows whether the retrained model is right when it disagrees with the built-in, before it is allowed out of shadow mode. Users requirement text must not be collected unless they opt in: "If we shadow public version, we risk pulling users data."'
semantic_text: When a local-semantic capability runs in shadow mode and the shadow log is enabled, Kibi must log each shadow answer next to the built-in answer in a local file in the project, never sent anywhere, and the log must be off unless the user enables it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 864b281f5ad7b6db2d5d52023102ca8829e50ececf5da722fb0c79eaf45e5721
semantic_inventory:
  - claim_key: CLAIM-0A47D3CB67B57F3B
    claim_text: When a local-semantic capability runs in shadow mode
    role: condition
    status: modeled
    span:
      start: 0
      end: 52
    subjects:
      - kibi.plugin.local_semantic
  - claim_key: CLAIM-6F704E4ED302CF42
    claim_text: the shadow log is enabled, Kibi must log each shadow answer next to the built-in answer in a local file in the project, never sent anywhere
    role: normative
    status: modeled
    span:
      start: 57
      end: 196
    subjects:
      - kibi.plugin.local_semantic
  - claim_key: CLAIM-E0E69F1C8EF9A08A
    claim_text: the log must be off unless the user enables it
    role: exception
    status: modeled
    span:
      start: 202
      end: 248
    subjects:
      - kibi.plugin.local_semantic
logic_claims:
  - CLAIM-0A47D3CB67B57F3B
  - CLAIM-6F704E4ED302CF42
  - CLAIM-E0E69F1C8EF9A08A
id: REQ-when-local-semantic-capability-runs-shadow
type: req
---
When a local-semantic capability runs in shadow mode and the shadow log is enabled, Kibi must log each shadow answer next to the built-in answer in a local file in the project, never sent anywhere, and the log must be off unless the user enables it.

## Context

So real use shows whether the retrained model is right when it disagrees with the built-in, before it is allowed out of shadow mode. Users requirement text must not be collected unless they opt in: "If we shadow public version, we risk pulling users data."

## Source

> Swap to v7.1 and log shadow
