---
title: The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:59:40.154Z'
rationale: A shared temporary directory locks out every user but the first, and another user who owns a state path could swap or read what the hooks trust.
semantic_text: The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 303d2932d6943d63fe0b0e5c168e661c7999d2602504fea41e9602a99d37d17f
semantic_inventory:
  - claim_key: CLAIM-2E9A6EDF0EDB47E6
    claim_text: The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user
    role: normative
    status: modeled
    span:
      start: 0
      end: 172
    subjects:
      - kibi.agent_core.session_state
logic_claims:
  - CLAIM-2E9A6EDF0EDB47E6
id: REQ-shared-session-state-store-keep-state
type: req
approved_by: maintainer
required_evidence: tested
---
The shared session state store must keep its state in a temporary directory of the current user and must refuse a state directory that is a symlink or owned by another user.

## Context

A shared temporary directory locks out every user but the first, and another user who owns a state path could swap or read what the hooks trust.
