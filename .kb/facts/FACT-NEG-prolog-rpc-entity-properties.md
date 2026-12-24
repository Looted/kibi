---
title: An entity that repeats a property is not refused
status: active
origin:
  kind: agent
  recorded_at: '2026-12-22T23:03:02.704Z'
value_int: 1
tags:
  - negative-path
fact_kind: property_value
subject_key: kibi.prolog.rpc
property_key: relationship_link_targets_omitted
operator: eq
value_type: int
id: FACT-NEG-prolog-rpc-entity-properties
type: fact
---
Given an entity that carries one key more than once, when the RPC server writes it, then the request succeeds with a list instead of failing with a duplicate key error.