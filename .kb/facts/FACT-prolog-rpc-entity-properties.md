---
title: An entity with several links of one type is returned with every target
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:02:50.278Z'
value_int: 0
claim_text: An entity returned by the RPC server must list the target ids of each relationship property, however many links the entity has
fact_kind: property_value
subject_key: kibi.prolog.rpc
property_key: relationship_link_targets_omitted
operator: eq
value_type: int
claim_key: CLAIM-47C52FD4FE123E4D
id: FACT-prolog-rpc-entity-properties
type: fact
---
Given a requirement with two specified_by links and one verified_by link, when the RPC server returns it, then each relationship property lists every target id.