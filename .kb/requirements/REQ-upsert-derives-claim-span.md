---
title: kb_upsert derives the span of a claim stated once
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:15.648Z'
  ref: 'Approved as written on 2026-12-25: "kb_upsert must derive the span of a semantic_inventory entry that gives no span when the described prose states its claim_text exactly once, and must refuse it otherwise."'
  approved_by: maintainer
firmness: default
rationale: Writers quote a claim and seldom count its bytes, so a missing span cost another call although the prose names one place.
semantic_text: kb_upsert must derive the span of a semantic_inventory entry that gives no span when the described prose states its claim_text exactly once, and must refuse it otherwise.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 169b8dcad03fcd3817fc35e5af026c75d58794566a3588aab7669510ba3a41f6
semantic_inventory:
  - claim_key: CLAIM-42EFD04339C70069
    claim_text: kb_upsert must derive the span of a semantic_inventory entry that gives no span when the described prose states its claim_text exactly once, and must refuse it otherwise
    role: normative
    status: modeled
    span:
      start: 0
      end: 169
    subjects:
      - kibi.claim_span_derivation
logic_claims:
  - CLAIM-42EFD04339C70069
id: REQ-upsert-derives-claim-span
type: req
required_evidence: tested
---
kb_upsert must derive the span of a semantic_inventory entry that gives no span when the described prose states its claim_text exactly once, and must refuse it otherwise.

## Context

Writers quote a claim and seldom count its bytes, so a missing span cost another call although the prose names one place.
