---
title: The staged gate must project the non-symbol knowledge into its scratch store from a cached snapshot plus the entities that differ
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-18, approving the staged gate projection cache requirements: "Approved"'
  approved_by: maintainer
  recorded_at: '2026-12-18T17:09:40.217Z'
rationale: 'On Kibi''s own repository a changed-files check took 11.5 s and about 7 s of it was rebuilding the same scratch store from scratch on every call: 7,491 entities and 121,104 triples sent as 148 batches of goals. Loading a snapshot of that store takes 0.25 s, so a repeated check takes about 6 s. The store a cache and delta give is checked to hold the triples, indexes and entities a fresh projection holds, so an unchanged entity that points at a changed or removed one has to be projected again.'
semantic_text: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must project again each unchanged entity that points at a changed or removed one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9b08e81039720a00a88ca558fe2811963071bb853d08be97da1775cdcd7c4d3a
semantic_inventory:
  - claim_key: CLAIM-0884A09376FEB74A
    claim_text: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must project again each unchanged entity that points at a changed or removed one
    role: normative
    status: modeled
    span:
      start: 0
      end: 248
logic_claims:
  - CLAIM-0884A09376FEB74A
id: REQ-staged-gate-project-non-symbol-knowledge
type: req
required_evidence: tested
---
The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must project again each unchanged entity that points at a changed or removed one.

## Context

On Kibi's own repository a changed-files check took 11.5 s and about 7 s of it was rebuilding the same scratch store from scratch on every call: 7,491 entities and 121,104 triples sent as 148 batches of goals. Loading a snapshot of that store takes 0.25 s, so a repeated check takes about 6 s. The store a cache and delta give is checked to hold the triples, indexes and entities a fresh projection holds, so an unchanged entity that points at a changed or removed one has to be projected again.
