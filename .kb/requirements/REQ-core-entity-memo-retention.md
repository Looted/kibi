---
title: The entity memo keeps every entity of one graph generation
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-22, approving the three Prolog RPC transport requirements (allow-listed J-frame methods, relationship properties as target-id lists, entity memo kept until the graph changes) as worded: "Approve all three".'
  approved_by: maintainer
  recorded_at: '2026-12-22T23:17:08.249Z'
semantic_text: The entity property memo must keep every entity looked up at one graph generation until the graph changes.
rationale: Check, coverage and proof runs pass over all entities repeatedly, so a memo that evicts in insertion order misses every lookup once the store holds more entities than its bound.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6ca91a06bc3f65703a47a05c73924b3a00ee167ffb158c8a3dbdac407f989220
semantic_inventory:
  - claim_key: CLAIM-ABE059A7A1ECCFC4
    claim_text: The entity property memo must keep every entity looked up at one graph generation until the graph changes
    role: normative
    status: modeled
    span:
      start: 0
      end: 105
logic_claims:
  - CLAIM-ABE059A7A1ECCFC4
id: REQ-core-entity-memo-retention
type: req
approved_by: maintainer
---
The entity property memo must keep every entity looked up at one graph generation until the graph changes.

## Context

Check, coverage and proof runs pass over all entities repeatedly, so a memo that evicts in insertion order misses every lookup once the store holds more entities than its bound.
