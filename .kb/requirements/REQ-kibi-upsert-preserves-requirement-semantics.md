---
title: Relationship-only requirement upserts keep the stored proposition ledger
status: open
required_evidence: tested
priority: must
tags:
  - upsert
  - semantic-inventory
  - scenarios
rationale: Test project onboarding failed to link 96 scenarios to existing requirements because each specified_by upsert had to resend the full semantic inventory.
semantic_text: A requirement upsert without semantic ledger fields and with unchanged prose must keep the stored proposition ledger. A requirement upsert that supplies semantic inventory entries or changes the prose must be checked exactly as sent.
semantic_clauses:
  - A requirement upsert without semantic ledger fields and with unchanged prose must keep the stored proposition ledger.
  - A requirement upsert that supplies semantic inventory entries or changes the prose must be checked exactly as sent.
logic_claims:
  - CLAIM-602AFB15929288C8
  - CLAIM-D6224BD3EB600205
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-06: test project onboarding round 3 (advisor roles, relationship upserts, review observations)'
  approved_by: maintainer
  recorded_at: '2026-10-06T20:44:05.993Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 69738ac0b2f3358802ba3f4ad35da7707957d4ec8cfa66088df2b85d664fc8e8
semantic_inventory:
  - claim_key: CLAIM-602AFB15929288C8
    claim_text: A requirement upsert without semantic ledger fields and with unchanged prose must keep the stored proposition ledger
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
  - claim_key: CLAIM-D6224BD3EB600205
    claim_text: A requirement upsert that supplies semantic inventory entries or changes the prose must be checked exactly as sent
    role: normative
    status: modeled
    span:
      start: 118
      end: 232
id: REQ-kibi-upsert-preserves-requirement-semantics
type: req
---
A requirement upsert without semantic ledger fields and with unchanged prose must keep the stored proposition ledger. A requirement upsert that supplies semantic inventory entries or changes the prose must be checked exactly as sent.

## Context

Linking scenarios to requirements after bootstrap is a relationship-only change: the agent sends `specified_by` and nothing about the prose. Before this, `kb_upsert` validated the payload as if it were the whole requirement, so every link had to resend the full semantic inventory, hash and claim list, and a test project's onboarding stalled on 96 such links. The stored ledger is now merged only when the payload would fail the ingestion boundary on its own and does not touch the ledger or the prose, so any change to meaning is still checked as sent.

Reworded 2026-12-14 to match the maintainer-approved statement of REQ-upsert-fills-derived-fields: semantic_inventory_version, semantic_source_field, semantic_source_hash and logic_claims are derived from the prose and replaced when sent, so the second sentence now names the semantic inventory entries, which stay the writer's judgment.
