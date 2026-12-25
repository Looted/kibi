---
title: A fact update replaces a typed value of another type
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:24.304Z'
  ref: 'Approved as written on 2026-12-25: "A fact update that sends a typed value field must replace the stored typed value of another type."'
  approved_by: maintainer
firmness: default
rationale: A fact stored with one value type could not be changed to another, because the stored value was kept beside the sent one and the write was refused.
semantic_text: A fact update that sends a typed value field must replace the stored typed value of another type.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ba73705b1a0024aa7d206d03779d6033177b2590356dccc0d6c69dd3a8a407dc
semantic_inventory:
  - claim_key: CLAIM-BCC3D2695E1FC90F
    claim_text: A fact update that sends a typed value field must replace the stored typed value of another type
    role: normative
    status: modeled
    span:
      start: 0
      end: 96
    subjects:
      - kibi.fact_value_update
logic_claims:
  - CLAIM-BCC3D2695E1FC90F
id: REQ-upsert-typed-value-replaces
type: req
required_evidence: tested
---
A fact update that sends a typed value field must replace the stored typed value of another type.

## Context

A fact stored with one value type could not be changed to another, because the stored value was kept beside the sent one and the write was refused.
