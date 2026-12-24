---
title: Concurrent authored-KB check collectors share one call-scoped authored snapshot
status: active
fact_kind: property_value
subject_key: kibi.check.collectors
property_key: shares_authored_kb_snapshot
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-587B43EB940AFA4A
claim_text: kibi check and kb_check must reuse a single call-scoped authored KB snapshot across authored Markdown, manifest, symbol-manifest, and relationship-shard collectors while emitting identical rule findings
tags:
  - check
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-21T18:17:19.160Z'
id: FACT-check-call-scoped-authored-snapshot-shared
type: fact
---
Concurrent authored-KB check collectors share one call-scoped authored snapshot.

## Context

Concurrent authored-KB check collectors previously re-walked and re-parsed the same .kb Markdown lanes, manifest, symbols.yaml, and relationship shards several times within one check invocation.