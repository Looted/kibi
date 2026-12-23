---
title: A write reads other spellings from a copy of the caller's input
status: open
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-23T10:59:57.809Z'
  ref: 'Approved as written on 2026-12-23: "A write operation must read other spellings from a copy of the caller''s input and leave the caller''s input unchanged."'
  approved_by: maintainer
rationale: A refused write and its retry name the values the caller sent, so reading them must not change that input.
semantic_text: A write operation must read other spellings from a copy of the caller's input and leave the caller's input unchanged.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 78e717d2537136d7cf636d9f5aed93e9a03144911272e5a3aab7642a4a10a70a
semantic_inventory:
  - claim_key: CLAIM-BBD2AD1AFF345E04
    claim_text: A write operation must read other spellings from a copy of the caller's input and leave the caller's input unchanged
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
logic_claims:
  - CLAIM-BBD2AD1AFF345E04
id: REQ-write-input-leaves-caller-input-unchanged
type: req
required_evidence: tested
---
A write operation must read other spellings from a copy of the caller's input and leave the caller's input unchanged.

## Context

A refused write and its retry name the values the caller sent, so reading them must not change that input.