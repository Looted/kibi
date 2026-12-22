---
title: An RPC entity lists every link target
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  recorded_at: '2026-12-22T22:58:12.358Z'
semantic_text: An entity returned by the RPC server must list the target ids of each relationship property, however many links the entity has.
rationale: An entity holds one value per link and a JSON object holds each key once, so an entity with two links of one type could not be returned at all.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 547f9e8ee48fec4978da9653bbf8b95caf34b7a68a2e84cf3c8433d493d31356
semantic_inventory:
  - claim_key: CLAIM-47C52FD4FE123E4D
    claim_text: An entity returned by the RPC server must list the target ids of each relationship property, however many links the entity has
    role: normative
    status: modeled
    span:
      start: 0
      end: 126
logic_claims:
  - CLAIM-47C52FD4FE123E4D
id: REQ-prolog-rpc-entity-properties
type: req
---
An entity returned by the RPC server must list the target ids of each relationship property, however many links the entity has.

## Context

An entity holds one value per link and a JSON object holds each key once, so an entity with two links of one type could not be returned at all.
