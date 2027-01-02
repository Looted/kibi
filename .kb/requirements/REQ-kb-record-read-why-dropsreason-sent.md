---
title: kb_record must read a why or dropsReason sent inside properties as the field of the same name at the top level
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:00.953Z'
rationale: A recorded rule whose reason was sent in properties was refused as missing its reason and the retry threw the sent reason away.
semantic_text: kb_record must read a why or dropsReason sent inside properties as the field of the same name at the top level.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: be7bf83493c61c45b05b2412c16530db79180534a46d3aab7d65f2c48d099748
semantic_inventory:
  - claim_key: CLAIM-608F244C3D81FBEA
    claim_text: kb_record must read a why or dropsReason sent inside properties as the field of the same name at the top level
    role: normative
    status: modeled
    span:
      start: 0
      end: 110
logic_claims:
  - CLAIM-608F244C3D81FBEA
id: REQ-kb-record-read-why-dropsreason-sent
type: req
semantic_clauses:
  - kb_record must read a why or dropsReason sent inside properties as the field of the same name at the top level.
required_evidence: tested
---
kb_record must read a why or dropsReason sent inside properties as the field of the same name at the top level.

## Context

A recorded rule whose reason was sent in properties was refused as missing its reason and the retry threw the sent reason away.
