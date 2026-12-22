---
title: Sync indexes stemmed Markdown body tokens internally and reuses stat-keyed search and sync file hashes
status: closed
priority: must
required_evidence: tested
tags:
  - search
  - sync
  - performance
semantic_text: kibi sync must index stemmed Markdown body tokens without exposing internal search_tokens properties in entity reads or audits while search and no-op sync checks reuse stat-keyed token caches and memoized file hashes.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 50e1d3667b068e42b9c3fedd790f0a50d6d93690f4e68c19cda28416c8929313
semantic_inventory:
  - claim_key: CLAIM-5ABFEF92B429ACDC
    claim_text: kibi sync must index stemmed Markdown body tokens without exposing internal search_tokens properties in entity reads or audits while search and no-op sync checks reuse stat-keyed token caches and memoized file hashes
    role: normative
    status: modeled
    span:
      start: 0
      end: 216
logic_claims:
  - CLAIM-5ABFEF92B429ACDC
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-21, approving Slice 5 of implementation_plan.md (bounded query caches, linear socket framing, call-scoped authored KB check snapshot, and Markdown body search token indexing): "The user has approved this document."'
  recorded_at: '2026-12-21T18:15:00.000Z'
id: REQ-search-markdown-body-token-index
type: req
---
kibi sync must index stemmed Markdown body tokens without exposing internal search_tokens properties in entity reads or audits while search and no-op sync checks reuse stat-keyed token caches and memoized file hashes.

## Context

Prolog lexical search previously bypassed the token index for every Markdown entity, and warm intent searches and no-op sync checks repeatedly re-read unchanged Markdown and relationship shard files.