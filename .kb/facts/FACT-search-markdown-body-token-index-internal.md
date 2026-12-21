---
title: Sync indexes Markdown body tokens internally and reuses stat-keyed search and sync hashes
status: active
fact_kind: property_value
subject_key: mcp.discovery
property_key: indexes_markdown_body_tokens_internally
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-5ABFEF92B429ACDC
claim_text: kibi sync must index stemmed Markdown body tokens without exposing internal search_tokens properties in entity reads or audits while search and no-op sync checks reuse stat-keyed token caches and memoized file hashes
tags:
  - search
  - sync
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:17:50.462Z'
id: FACT-search-markdown-body-token-index-internal
type: fact
---
Sync indexes Markdown body tokens internally and reuses stat-keyed search and sync hashes.

## Context

Prolog lexical search previously bypassed the token index for every Markdown entity, and warm intent searches and no-op sync checks repeatedly re-read unchanged Markdown and relationship shard files.