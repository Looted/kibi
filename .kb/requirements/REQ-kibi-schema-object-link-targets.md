---
title: A requirement can link to an object of a configured SQL schema
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"'
  recorded_at: '2026-12-31T15:18:19.205Z'
semantic_text: kb_record and implementedBy must accept the name of an object of a configured SQL schema when the migrations leave that object in the schema. kb_record and implementedBy must refuse an unknown object name and list the nearest names.
rationale: Migrations are only added to, so a rule linked to the migration that created a policy is not looked at again when a later migration replaces or drops it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 09185dd61f68bfc6041d0ba40707c6c2490f83136501a9c11652a85cbfb86d9f
semantic_inventory:
  - claim_key: CLAIM-EA6C1D105DB5CA8A
    claim_text: kb_record and implementedBy must accept the name of an object of a configured SQL schema when the migrations leave that object in the schema. kb_record and implementedBy must refuse an unknown object name and list the nearest names
    role: normative
    status: modeled
    span:
      start: 0
      end: 231
    subjects:
      - kibi.schema_object.link
logic_claims:
  - CLAIM-EA6C1D105DB5CA8A
id: REQ-kibi-schema-object-link-targets
type: req
---
kb_record and implementedBy must accept the name of an object of a configured SQL schema when the migrations leave that object in the schema. kb_record and implementedBy must refuse an unknown object name and list the nearest names.

## Context

Migrations are only added to, so a rule linked to the migration that created a policy is not looked at again when a later migration replaces or drops it.

## Source

> Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"
