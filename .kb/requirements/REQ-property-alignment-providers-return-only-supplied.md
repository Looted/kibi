---
title: Property alignment providers must return only supplied candidate property keys or new_property with compatible physical dimensions, and external property alignment must run only on allowlisted modeling operations
status: open
firmness: firm
origin:
  kind: human
  ref: Approved the requirements.
  recorded_at: '2026-12-21T22:38:57.434Z'
rationale: Aligning synonymous property keys on an already-resolved subject lets SWI-Prolog converge canonical signatures without modifying existing v1 capability contracts (ADR-capability-plugins-v1) or weakening check determinism.
semantic_text: Property alignment providers must return only supplied candidate property keys or new_property with compatible physical dimensions, and external property alignment must run only on allowlisted modeling operations.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e6ecbee8f85a1e61b13520997f5d7550d408f2a8021f5c99e711a87ec5cabccc
semantic_inventory:
  - claim_key: CLAIM-746AEA6A560BD955
    claim_text: Property alignment providers must return only supplied candidate property keys or new_property with compatible physical dimensions
    role: normative
    status: modeled
    span:
      start: 0
      end: 130
    subjects:
      - kibi.plugin.property_alignment
  - claim_key: CLAIM-6ED58A60DEB3106B
    claim_text: external property alignment must run only on allowlisted modeling operations
    role: normative
    status: modeled
    span:
      start: 136
      end: 212
    subjects:
      - kibi.plugin.property_alignment
logic_claims:
  - CLAIM-746AEA6A560BD955
  - CLAIM-6ED58A60DEB3106B
id: REQ-property-alignment-providers-return-only-supplied
type: req
approved_by: maintainer
approval_ref: Approved the requirements.
---
Property alignment providers must return only supplied candidate property keys or new_property with compatible physical dimensions, and external property alignment must run only on allowlisted modeling operations.

## Context

Aligning synonymous property keys on an already-resolved subject lets SWI-Prolog converge canonical signatures without modifying existing v1 capability contracts (ADR-capability-plugins-v1) or weakening check determinism.

## Source

> Approved the requirements.
