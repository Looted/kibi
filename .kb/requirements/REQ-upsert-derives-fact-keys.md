---
title: kb_upsert derives and replaces fact claim_key and predicate canonical_key
status: open
firmness: firm
semantic_text: kb_upsert must derive and fill or replace a grounding fact claim_key from claim_text and a predicate fact canonical_key from predicate_name and predicate_args, reporting each filled or replaced key in derivedFields.
rationale: Agents hand-copied stale claim_key hashes or omitted canonical_key on predicate facts, causing avoidable write refusals for keys Kibi computes deterministically from the sent fields.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b8a53620409d3c4a34611b8d1acebdd394398c24890878f282129ba7efbdb46e
semantic_inventory:
  - claim_key: CLAIM-CD1862F50F17F569
    claim_text: kb_upsert must derive and fill or replace a grounding fact claim_key from claim_text and a predicate fact canonical_key from predicate_name and predicate_args, reporting each filled or replaced key in derivedFields
    role: normative
    status: modeled
    span:
      start: 0
      end: 214
    subjects:
      - kibi.fact_key_derivation
logic_claims:
  - CLAIM-CD1862F50F17F569
origin:
  kind: human
  approved_by: Looted
  ref: 'User approved in chat: "Approve all" (following "D4 A" and "Ok, proceed with the plan.")'
  recorded_at: '2026-12-29T10:00:19.943Z'
id: REQ-upsert-derives-fact-keys
type: req
---
kb_upsert must derive and fill or replace a grounding fact claim_key from claim_text and a predicate fact canonical_key from predicate_name and predicate_args, reporting each filled or replaced key in derivedFields.

## Context

Agents hand-copied stale claim_key hashes or omitted canonical_key on predicate facts, causing avoidable write refusals for keys Kibi computes deterministically from the sent fields.
