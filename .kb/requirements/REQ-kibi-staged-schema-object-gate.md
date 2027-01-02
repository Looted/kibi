---
title: kibi check --staged judges a change of a linked schema object like an edit of linked code
status: open
priority: should
required_evidence: tested
semantic_text: kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements. kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run.
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"'
  recorded_at: '2027-01-01T20:48:07.666Z'
rationale: A later migration can remove what a rule asks for without touching the file the rule was linked to.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0c228087db64ac7122a70f6af02fa0e1ec685d3156799b77f09e57ec891b961e
semantic_inventory:
  - claim_key: CLAIM-F6FBDBC270A7E70B
    claim_text: kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements
    role: normative
    status: modeled
    span:
      start: 0
      end: 157
    subjects:
      - kibi.schema_object.gate
  - claim_key: CLAIM-2BABC8953C27928B
    claim_text: kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run
    role: normative
    status: modeled
    span:
      start: 159
      end: 270
    subjects:
      - kibi.schema_object.gate
logic_claims:
  - CLAIM-F6FBDBC270A7E70B
  - CLAIM-2BABC8953C27928B
id: REQ-kibi-staged-schema-object-gate
type: req
semantic_clauses:
  - kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements
  - kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run
---
kibi check --staged must treat a linked schema object whose definition differs or that is gone after the staged migrations as edited code of its requirements. kibi check --staged must block the commit when the staged migrations of a schema with linked objects do not run.

## Context

A later migration can remove what a rule asks for without touching the file the rule was linked to.

## Source

> Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"
