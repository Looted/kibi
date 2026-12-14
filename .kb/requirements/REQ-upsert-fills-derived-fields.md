---
title: kb_upsert derives the requirement values it can compute, reports them as derivedFields and still refuses coherence failures
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - mutation
  - modeling
  - mcp
origin:
  kind: human
  ref: Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them, report each as derivedFields in the result, and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews)."
  approved_by: maintainer
  recorded_at: '2026-12-14T08:04:00.000Z'
semantic_text: kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them, report each as derivedFields in the result, and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews).
semantic_clauses:
  - kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them
  - report each as derivedFields in the result
  - and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews)
rationale: Agents sent requirement writes with a stale inventory contract, or an update without title and status, and were refused for values Kibi computes itself; each refusal cost a retry. Reason as the change states it (.changeset/upsert-fills-derived-fields.md).
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 52b3182fe15b3d6479db3a0b83551c31cb71ff9c53bcd175d9d58fd4eabfafac
semantic_inventory:
  - claim_key: CLAIM-317473BA8D18B29E
    claim_text: kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them
    role: normative
    status: modeled
    span:
      start: 0
      end: 220
  - claim_key: CLAIM-551AB1E1B18544ED
    claim_text: report each as derivedFields in the result
    role: descriptive
    status: modeled
    span:
      start: 222
      end: 264
  - claim_key: CLAIM-DB281A8935A795C7
    claim_text: and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews)
    role: descriptive
    status: modeled
    span:
      start: 266
      end: 375
logic_claims:
  - CLAIM-317473BA8D18B29E
  - CLAIM-551AB1E1B18544ED
  - CLAIM-DB281A8935A795C7
id: REQ-upsert-fills-derived-fields
type: req
---
kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them, report each as derivedFields in the result, and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews).

## Context

Agents sent requirement writes with a stale inventory contract, or an update without title and status, and were refused for values Kibi computes itself; each refusal cost a retry. Reason as the change states it (.changeset/upsert-fills-derived-fields.md).

## Source

> Owner's approval on 2026-12-14 (decision card "Approve all three as worded", 08:04Z) of the statement "kb_upsert must derive and fill in a requirement's semantic inventory version, source field, source hash and logic claims (replacing a stale or malformed value) and the stored title and status of an update that omits them, report each as derivedFields in the result, and still refuse coherence failures (missing propositions, a firm decision, unresolved symbols, pair reviews)."
