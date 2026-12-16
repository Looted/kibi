---
title: kb_upsert with removeRelationships must remove each relationship from the store, the relationship…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-16T13:31:00.082Z'
rationale: A relationship removed only from the authored file or the store returns from a relationship shard at the next sync, so a removal has to reach every place that declares it together with the write that asks for it.
semantic_text: kb_upsert with removeRelationships must remove each relationship from the store, the relationship shards and the authored documents in the same atomic write.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4a2d8488425c77af1c8d7be7e0c2c0017ceb8828eddd409ff392942fe70b4e4a
semantic_inventory:
  - claim_key: CLAIM-54909F68F07BE9BF
    claim_text: kb_upsert with removeRelationships must remove each relationship from the store, the relationship shards and the authored documents in the same atomic write
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
logic_claims:
  - CLAIM-54909F68F07BE9BF
id: REQ-kb-upsert-removerelationships-remove-each-relationship
type: req
required_evidence: tested
---
kb_upsert with removeRelationships must remove each relationship from the store, the relationship shards and the authored documents in the same atomic write.

## Context

A relationship removed only from the authored file or the store returns from a relationship shard at the next sync, so a removal has to reach every place that declares it together with the write that asks for it.
