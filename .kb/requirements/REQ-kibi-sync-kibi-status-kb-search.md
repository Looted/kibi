---
title: kibi sync, kibi status and kb_search must name an authored KB source file that git does not track and tell the person to stage it
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:29.473Z'
rationale: An untracked requirement file is ignored by sync, so the KB looked complete while the file was missing from it.
semantic_text: kibi sync, kibi status and kb_search must name an authored KB source file that git does not track and tell the person to stage it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2f7e2a80ce0b9c1fa033c25c30f83d108bfa751125ae60dcbfbe1e3b1ae47b42
semantic_inventory:
  - claim_key: CLAIM-B0DCE69F0E93A5F2
    claim_text: kibi sync, kibi status and kb_search must name an authored KB source file that git does not track and tell the person to stage it
    role: normative
    status: modeled
    span:
      start: 0
      end: 129
    subjects:
      - kibi.sync.untracked_source
logic_claims:
  - CLAIM-B0DCE69F0E93A5F2
id: REQ-kibi-sync-kibi-status-kb-search
type: req
required_evidence: tested
---
kibi sync, kibi status and kb_search must name an authored KB source file that git does not track and tell the person to stage it.

## Context

An untracked requirement file is ignored by sync, so the KB looked complete while the file was missing from it.
