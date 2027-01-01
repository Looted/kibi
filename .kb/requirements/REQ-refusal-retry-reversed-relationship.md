---
title: A refused reversed relationship is retried from the entity that owns it
status: open
semantic_text: The retry input of a kb_upsert refused for relationships that start at one other entity must write those relationships from that entity, as implementedBy or plannedFacts where that keeps them in one write.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 16651b11e658c5ca4b4915780ba47062bc2d996cc2e031dcb770de0cb2ec4bd3
semantic_inventory:
  - claim_key: CLAIM-4D9C9C81155FF8DC
    claim_text: The retry input of a kb_upsert refused for relationships that start at one other entity must write those relationships from that entity, as implementedBy or plannedFacts where that keeps them in one write
    role: normative
    status: modeled
    span:
      start: 0
      end: 204
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-4D9C9C81155FF8DC
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "The retry input of a kb_upsert refused for relationships that start at one other entity must write those relationships from that entity, as implementedBy or plannedFacts where that keeps them in one write."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:44:20.833Z'
id: REQ-refusal-retry-reversed-relationship
type: req
required_evidence: tested
---
The retry input of a kb_upsert refused for relationships that start at one other entity must write those relationships from that entity, as implementedBy or plannedFacts where that keeps them in one write.

## Context

Recorded from buildSourceMismatchRetry in packages/cli/src/operations/mutation/upsert-retries.ts. A stored symbol implementing the upserted requirement becomes implementedBy; grounding links to the upserted fact become that requirement's upsert with the fact in plannedFacts; any other relationship becomes an upsert of its from entity, marked not ready when the refused call carried properties or a document. A fact call holding a field the plannedFacts form cannot carry is retried as the owner's upsert, and a constrains link written as a grounding link is named in the reason. Relationships from several other entities get no retry. Reason not stated.