---
title: Read-query caches enforce LRU entry and byte limits without wiping on read-only goals
status: active
fact_kind: property_value
subject_key: kibi.engine.journal
property_key: bounds_query_cache_lru
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-AF158F892E407AEE
claim_text: Prolog and engine read-query caches must bound retained entry count, single-entry byte size, and aggregate byte footprint using LRU eviction while keeping cached answers across non-cacheable read-only queries
tags:
  - prolog
  - engine
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:16:00.738Z'
id: FACT-prolog-bounded-query-cache-lru
type: fact
---
Read-query caches enforce LRU entry and byte limits without wiping on read-only goals.

## Context

Unbounded in-memory query caches could grow without a byte ceiling, and invalidating PrologProcess cache on non-cacheable read-only queries discarded warm read answers unnecessarily.