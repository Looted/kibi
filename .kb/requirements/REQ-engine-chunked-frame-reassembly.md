---
title: Engine socket readers accumulate chunked frames linearly and revalidate memoized runtime directories
status: open
priority: must
required_evidence: tested
tags:
  - engine
  - socket
  - performance
semantic_text: Engine socket frame readers must reassemble split multi-chunk frames without per-chunk buffer concatenation, reject frames larger than 64 MiB, and revalidate memoized runtime directories against directory ownership and mode.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7e4cad1d28818fe5c0a7a4476ad668d45d6a635ec280023250e852b807cd2e28
semantic_inventory:
  - claim_key: CLAIM-9B5F036CE7B8E8DB
    claim_text: Engine socket frame readers must reassemble split multi-chunk frames without per-chunk buffer concatenation, reject frames larger than 64 MiB, and revalidate memoized runtime directories against directory ownership and mode
    role: normative
    status: modeled
    span:
      start: 0
      end: 223
logic_claims:
  - CLAIM-9B5F036CE7B8E8DB
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-21, approving Slice 5 of implementation_plan.md (bounded query caches, linear socket framing, call-scoped authored KB check snapshot, and Markdown body search token indexing): "The user has approved this document."'
  recorded_at: '2026-12-21T18:15:00.000Z'
id: REQ-engine-chunked-frame-reassembly
type: req
---
Engine socket frame readers must reassemble split multi-chunk frames without per-chunk buffer concatenation, reject frames larger than 64 MiB, and revalidate memoized runtime directories against directory ownership and mode.

## Context

Per-chunk Buffer.concat reassembly scaled quadratically on multi-megabyte engine replies, and repeated runtimeDirectory probes executed redundant filesystem writes on every socket lookup.