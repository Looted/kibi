---
title: The engine daemon forwards only read-only RPC methods
status: open
priority: should
semantic_text: The engine daemon must forward only read-only typed RPC methods to its clients.
rationale: Clients need typed reads from the branch engine without sending goal text, and a typed write on the same route would skip the source-first write path.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1c5b2c25337b05f1e540f41cc322e1fe124c1c18d52e6373b26e58b622d858db
semantic_inventory:
  - claim_key: CLAIM-73990D91E10B2D34
    claim_text: The engine daemon must forward only read-only typed RPC methods to its clients
    role: normative
    status: modeled
    span:
      start: 0
      end: 78
logic_claims:
  - CLAIM-73990D91E10B2D34
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:51:50.087Z'
id: REQ-kibi-engine-rpc-forwarding
type: req
approved_by: maintainer
required_evidence: tested
---
The engine daemon must forward only read-only typed RPC methods to its clients.

## Context

Test plan derivation reads typed obligations from the branch engine, and the daemon refuses goal text from clients. A typed write on the same route would skip the source-first write path.