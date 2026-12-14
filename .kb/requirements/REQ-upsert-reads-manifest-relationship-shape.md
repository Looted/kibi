---
title: kb_upsert records a {type, target} relationship from the upserted entity, or refuses it with a {from, to, type} retry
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
  ref: Owner's approval on 2026-12-14 of the statement "When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type, and otherwise refuse it with a retry input in the {from, to, type} shape."
  approved_by: maintainer
  recorded_at: '2026-12-14T14:57:53.000Z'
semantic_text: When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type, and otherwise refuse it with a retry input in the {from, to, type} shape.
semantic_clauses:
  - When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type
  - and otherwise refuse it with a retry input in the {from, to, type} shape
rationale: 'An agent upserted a symbol with relationships [{type: "implements", target: "REQ-x"}], the shape .kb/symbols.yaml writes, and was refused with VALIDATION_FAILED because kb_upsert takes {from, to, type}; the call had to be rewritten and sent again. Reason as the change states it (.changeset/upsert-manifest-relationship-shape.md).'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 2fcfa0694915ab24421778d310dfa2e70c2770b9ccde60b933e024f54a7bc683
semantic_inventory:
  - claim_key: CLAIM-7801F901AA204D57
    claim_text: When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type
    role: condition
    status: modeled
    span:
      start: 0
      end: 208
  - claim_key: CLAIM-C00BC9140FDA7B64
    claim_text: and otherwise refuse it with a retry input in the {from, to, type} shape
    role: descriptive
    status: modeled
    span:
      start: 210
      end: 282
logic_claims:
  - CLAIM-7801F901AA204D57
  - CLAIM-C00BC9140FDA7B64
id: REQ-upsert-reads-manifest-relationship-shape
type: req
---
When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type, and otherwise refuse it with a retry input in the {from, to, type} shape.

## Context

An agent upserted a symbol with relationships [{type: "implements", target: "REQ-x"}], the shape .kb/symbols.yaml writes, and was refused with VALIDATION_FAILED because kb_upsert takes {from, to, type}; the call had to be rewritten and sent again. Reason as the change states it (.changeset/upsert-manifest-relationship-shape.md).

## Source

> Owner's approval on 2026-12-14 of the statement "When kb_upsert is given a relationship written as the .kb manifests write it, {type, target}, it must record the relationship from the upserted entity to target when that entity can be the source of that type, and otherwise refuse it with a retry input in the {from, to, type} shape."
