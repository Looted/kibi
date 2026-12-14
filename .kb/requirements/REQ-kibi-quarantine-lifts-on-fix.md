---
title: A quarantined source leaves quarantine on the next sync that compiles it
status: open
priority: must
required_evidence: tested
tags:
  - sync
  - quarantine
firmness: default
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:14:54.656Z'
semantic_text: A quarantined source must leave quarantine on the next sync that finds it compilable, whether the fix was an edit, a git add, or a kb_upsert. Relationships that pointed at its entities must be asserted again on that sync.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f2c8a8ad204879ff22df431dbbfc235ab1f859a4fcad4f4537c9445ef8307388
semantic_inventory:
  - claim_key: CLAIM-05F26035DC49B524
    claim_text: A quarantined source must leave quarantine on the next sync that finds it compilable, whether the fix was an edit, a git add, or a kb_upsert
    role: normative
    status: modeled
    span:
      start: 0
      end: 140
  - claim_key: CLAIM-71657A0BC567C64E
    claim_text: Relationships that pointed at its entities must be asserted again on that sync
    role: normative
    status: modeled
    span:
      start: 142
      end: 220
logic_claims:
  - CLAIM-05F26035DC49B524
  - CLAIM-71657A0BC567C64E
rationale: Quarantine is a state a fix has to be able to end without a special command, otherwise a repaired file would stay out of the store and the relationships that pointed at it would stay lost.
id: REQ-kibi-quarantine-lifts-on-fix
type: req
---
A quarantined source must leave quarantine on the next sync that finds it compilable, whether the fix was an edit, a git add, or a kb_upsert. Relationships that pointed at its entities must be asserted again on that sync.

## Context

Quarantine is a state a fix has to be able to end without a special command, otherwise a repaired file would stay out of the store and the relationships that pointed at it would stay lost.
