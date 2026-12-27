---
title: kb_search weighs query words over every Markdown entity of the requested type
status: open
priority: must
required_evidence: tested
tags:
  - search
  - performance
semantic_text: kb_search must keep every Markdown-backed entity of the requested type in the candidate pool it weighs query words over, and reuse stat-keyed token cache entries and memoized file hashes instead of rereading unchanged sources.
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-22, approving the requirement that kb_search ranks over every entity of the requested type, with the Markdown body-token prefilter that caused the typed recall loss removed: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-22T22:51:33.397Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: a3e7835e198690a350d77cbf74e2b2bffe587e13442a0495897ec86aa8f03010
semantic_inventory:
  - claim_key: CLAIM-0B237AAFED1CBE4D
    claim_text: kb_search must keep every Markdown-backed entity of the requested type in the candidate pool it weighs query words over, and reuse stat-keyed token cache entries and memoized file hashes instead of rereading unchanged sources
    role: normative
    status: modeled
    span:
      start: 0
      end: 225
    subjects:
      - kibi.mcp.discovery
logic_claims:
  - CLAIM-0B237AAFED1CBE4D
id: REQ-search-full-typed-ranking-pool
type: req
rationale: Document frequency decides how much each query word counts. Narrowing Markdown candidates to those whose body contains a query word changes those weights, so typed queries that used to match returned fewer results or none. Prolog lexical search previously bypassed the token index for every Markdown entity, and warm intent searches and no-op sync checks repeatedly re-read unchanged Markdown and relationship shard files.
approved_by: maintainer
---
kb_search must keep every Markdown-backed entity of the requested type in the candidate pool it weighs query words over, and reuse stat-keyed token cache entries and memoized file hashes instead of rereading unchanged sources.

## Why

Document frequency decides how much each query word counts. Narrowing Markdown candidates to those whose body contains a query word changes those weights, so typed queries that used to match returned fewer results or none. Prolog lexical search previously bypassed the token index for every Markdown entity, and warm intent searches and no-op sync checks repeatedly re-read unchanged Markdown and relationship shard files.

## Why this changed

REQ-search-markdown-body-token-index required kibi sync to index Markdown body tokens so lexical search could drop documents early. Ranking needs every document for its weights, so the index filtered nothing that could be left out, and it was removed.
