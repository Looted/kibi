---
title: Internal search_tokens leaks into entity properties or audit logs
status: active
fact_kind: property_value
subject_key: mcp.discovery
property_key: indexes_markdown_body_tokens_internally
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
  - search
  - sync
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:17:53.275Z'
id: FACT-CASE-search-markdown-body-token-index-LEAKED-PROP
type: fact
---
Internal search_tokens leaks into entity properties or audit logs.

## Context

Negative-path witness for REQ-search-markdown-body-token-index.