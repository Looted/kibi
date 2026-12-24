---
title: Multi-rule kb_check runs share one call-scoped authored KB snapshot across collectors
status: open
priority: must
required_evidence: tested
tags:
  - check
  - performance
semantic_text: kibi check and kb_check must reuse a single call-scoped authored KB snapshot across authored Markdown, manifest, symbol-manifest, and relationship-shard collectors while emitting identical rule findings.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0e13b0da8b5869ef42d0faf022761a876088358c29a3872ed2fd545f35f79a21
semantic_inventory:
  - claim_key: CLAIM-587B43EB940AFA4A
    claim_text: kibi check and kb_check must reuse a single call-scoped authored KB snapshot across authored Markdown, manifest, symbol-manifest, and relationship-shard collectors while emitting identical rule findings
    role: normative
    status: modeled
    span:
      start: 0
      end: 202
logic_claims:
  - CLAIM-587B43EB940AFA4A
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-21, approving Slice 5 of implementation_plan.md (bounded query caches, linear socket framing, call-scoped authored KB check snapshot, and Markdown body search token indexing): "The user has approved this document."'
  recorded_at: '2026-12-21T18:15:00.000Z'
id: REQ-check-call-scoped-authored-snapshot
type: req
---
kibi check and kb_check must reuse a single call-scoped authored KB snapshot across authored Markdown, manifest, symbol-manifest, and relationship-shard collectors while emitting identical rule findings.

## Context

Concurrent authored-KB check collectors previously re-walked and re-parsed the same .kb Markdown lanes, manifest, symbols.yaml, and relationship shards several times within one check invocation.