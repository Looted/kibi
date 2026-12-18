---
title: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-18T16:32:30.826Z'
rationale: 'On Kibi''s own repository a changed-files check took 11.5 s and about 7 s of it was rebuilding the same scratch store from scratch on every call: 7,491 entities and 121,104 triples sent as 148 batches of goals. Loading a snapshot of that store takes 0.25 s, so a repeated check takes about 6 s. The cache is keyed by the Prolog core sources, SWI-Prolog, the Kibi package versions and the projection version, and the store a cache and delta give is checked to hold the triples, indexes and entities a fresh projection holds.'
semantic_text: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must fall back to a full projection when the cache is missing, unreadable, of another key or too far from the staged knowledge.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 6a16d1384c644d8b2998c6e3afcbf2d1a20742ddf2cb81c4c4b4c6c6995e8b92
semantic_inventory:
  - claim_key: CLAIM-1FE6D09A55EFEC30
    claim_text: The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must fall back to a full projection when the cache is missing, unreadable, of another key or too far from the staged knowledge
    role: normative
    status: missing
    span:
      start: 0
      end: 294
    subjects:
      - kibi.branch_store.projection_cache
logic_claims:
  - CLAIM-1FE6D09A55EFEC30
id: REQ-staged-gate-project-non-symbol-knowledge
type: req
---
The staged gate must project the non-symbol knowledge into its scratch store from a snapshot cached in the branch store plus only the entities that differ from it, and must fall back to a full projection when the cache is missing, unreadable, of another key or too far from the staged knowledge.

## Context

On Kibi's own repository a changed-files check took 11.5 s and about 7 s of it was rebuilding the same scratch store from scratch on every call: 7,491 entities and 121,104 triples sent as 148 batches of goals. Loading a snapshot of that store takes 0.25 s, so a repeated check takes about 6 s. The cache is keyed by the Prolog core sources, SWI-Prolog, the Kibi package versions and the projection version, and the store a cache and delta give is checked to hold the triples, indexes and entities a fresh projection holds.
