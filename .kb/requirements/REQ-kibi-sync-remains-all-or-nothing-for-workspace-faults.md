---
title: kibi sync stops the whole sync on a workspace fault
status: open
priority: should
required_evidence: tested
tags:
  - sync
  - quarantine
origin:
  kind: agent
  ref: Maintainer decision approving the per-source quarantine design and its requirement items 6 and 7 as proposed; the English statement was written by the implementer from the approved summary.
  approved_by: maintainer
  recorded_at: '2026-12-14T13:37:51.543Z'
semantic_text: 'kibi sync must stop without publishing anything on a failure of the workspace rather than of one source: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store layout or a store newer than the CLI, an engine, lock, save or publish failure, a damaged coordinate artifact, and a pending-source receipt path that escapes the workspace.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2ce06a05afee1ad5c9d8677956be9bac633d69e88b4d7d73eadbe0f02101ae8e
semantic_inventory:
  - claim_key: CLAIM-281F018103A21DFC
    claim_text: 'kibi sync must stop without publishing anything on a failure of the workspace rather than of one source: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store layout or a store newer than the CLI, an engine, lock, save or publish failure, a damaged coordinate artifact, and a pending-source receipt path that escapes the workspace'
    role: normative
    status: modeled
    span:
      start: 0
      end: 358
logic_claims:
  - CLAIM-281F018103A21DFC
rationale: Quarantine is for one source that cannot compile. A fault of the workspace itself leaves no store that could be trusted, so publishing anything beside it would hide the fault.
id: REQ-kibi-sync-remains-all-or-nothing-for-workspace-faults
type: req
---
kibi sync must stop without publishing anything on a failure of the workspace rather than of one source: unresolved Git conflicts, a branch that cannot be resolved, a legacy branch store layout or a store newer than the CLI, an engine, lock, save or publish failure, a damaged coordinate artifact, and a pending-source receipt path that escapes the workspace.

## Context

Quarantine is for one source that cannot compile. A fault of the workspace itself leaves no store that could be trusted, so publishing anything beside it would hide the fault.

## Source

> Maintainer decision approving the per-source quarantine design and its requirement items 6 and 7 as proposed; the English statement was written by the implementer from the approved summary.
