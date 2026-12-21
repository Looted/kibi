---
title: Prolog and engine read-query caches bound memory with LRU eviction and preserve cached reads across read-only goals
status: open
priority: must
required_evidence: tested
tags:
  - prolog
  - engine
  - performance
semantic_text: Prolog and engine read-query caches must bound retained entry count, single-entry byte size, and aggregate byte footprint using LRU eviction while keeping cached answers across non-cacheable read-only queries.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 04361670f2dc28c6410c0ba70b41bcc3376b2affe788878388c7a3088055d915
semantic_inventory:
  - claim_key: CLAIM-AF158F892E407AEE
    claim_text: Prolog and engine read-query caches must bound retained entry count, single-entry byte size, and aggregate byte footprint using LRU eviction while keeping cached answers across non-cacheable read-only queries
    role: normative
    status: modeled
    span:
      start: 0
      end: 208
logic_claims:
  - CLAIM-AF158F892E407AEE
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-21, approving Slice 5 of implementation_plan.md (bounded query caches, linear socket framing, call-scoped authored KB check snapshot, and Markdown body search token indexing): "The user has approved this document."'
  recorded_at: '2026-12-21T18:15:00.000Z'
id: REQ-prolog-bounded-query-cache
type: req
---
Prolog and engine read-query caches must bound retained entry count, single-entry byte size, and aggregate byte footprint using LRU eviction while keeping cached answers across non-cacheable read-only queries.

## Context

Unbounded in-memory query caches could grow without a byte ceiling, and invalidating PrologProcess cache on non-cacheable read-only queries discarded warm read answers unnecessarily.