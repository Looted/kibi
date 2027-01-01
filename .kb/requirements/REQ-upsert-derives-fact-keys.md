---
title: kb_upsert derives omitted fact claim_key and predicate canonical_key
status: open
firmness: firm
semantic_text: kb_upsert must derive and fill an omitted grounding fact claim_key from claim_text and an omitted predicate fact canonical_key from predicate_name and predicate_args, reporting each filled key in derivedFields.
rationale: Filling omitted claim_key and canonical_key eliminates avoidable write refusals while keeping mismatched sent keys refused so grounding accuracy is preserved.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3d6e999f0c495fccc794cfeedcb6bcdac45f1e97d32d2cc125e6db6a07439298
semantic_inventory:
  - claim_key: CLAIM-44A6EE40DC9A5038
    claim_text: kb_upsert must derive and fill an omitted grounding fact claim_key from claim_text and an omitted predicate fact canonical_key from predicate_name and predicate_args, reporting each filled key in derivedFields
    role: normative
    status: modeled
    span:
      start: 0
      end: 209
    subjects:
      - kibi.fact_key_derivation
logic_claims:
  - CLAIM-44A6EE40DC9A5038
origin:
  kind: human
  approved_by: Piotr Franczyk
  ref: 'Piotr Franczyk (2026-12-29): "Do the first, cleaner solution. Accuracy is our #1 goal" — fill omitted fact keys only, refuse mismatched sent keys.'
  recorded_at: '2026-12-29T11:24:04.551Z'
id: REQ-upsert-derives-fact-keys
type: req
approval_ref: 'Piotr Franczyk (2026-12-29): "Do the first, cleaner solution. Accuracy is our #1 goal" — fill omitted fact keys only, refuse mismatched sent keys.'
---
kb_upsert must derive and fill an omitted grounding fact claim_key from claim_text and an omitted predicate fact canonical_key from predicate_name and predicate_args, reporting each filled key in derivedFields.

## Source

> Piotr Franczyk (2026-12-29): "Do the first, cleaner solution. Accuracy is our #1 goal" — fill omitted fact keys only, refuse mismatched sent keys.
