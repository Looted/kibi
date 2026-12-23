---
title: A J frame runs only an allow-listed RPC method
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-22, approving the three Prolog RPC transport requirements (allow-listed J-frame methods, relationship properties as target-id lists, entity memo kept until the graph changes) as worded: "Approve all three".'
  approved_by: maintainer
  recorded_at: '2026-12-22T23:16:58.506Z'
semantic_text: The Prolog query server must run a J frame only as a method on the RPC allow-list and never as a Prolog goal.
rationale: The typed transport exists so that a caller can pass values as data instead of building them into a Prolog goal that the server then runs.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3bd99b44d69a4f38ae183a0fd9011665b80937b58eaddc9d695ff939d09772d5
semantic_inventory:
  - claim_key: CLAIM-B6E2475FB59AF4B6
    claim_text: The Prolog query server must run a J frame only as a method on the RPC allow-list and never as a Prolog goal
    role: normative
    status: modeled
    span:
      start: 0
      end: 108
logic_claims:
  - CLAIM-B6E2475FB59AF4B6
id: REQ-prolog-typed-rpc-allow-list
type: req
approved_by: maintainer
---
The Prolog query server must run a J frame only as a method on the RPC allow-list and never as a Prolog goal.

## Context

The typed transport exists so that a caller can pass values as data instead of building them into a Prolog goal that the server then runs.
