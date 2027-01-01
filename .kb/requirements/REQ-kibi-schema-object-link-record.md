---
title: Which symbol record a schema object link uses
status: open
priority: should
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-31, on which record a schema object link uses: "Approve this rule"'
  recorded_at: '2026-12-31T17:20:09.001Z'
semantic_text: A link that kb_record or implementedBy makes to a schema object must reuse the symbol record of that name when the record's migration belongs to the object's kibi.schemas entry and to no other entry. A deleted .sql migration belongs to every entry whose files patterns, less its exclude patterns, take in its path. When no such record exists, the link must make a new one, and when several do, the link must be refused. The linked record must name the migration that last changed the object's definition as the SQL plugin reports it, or the migration the link names when another entry runs that last one too.
rationale: Migrations are added, and a squash replaces them, so a link has to find the record it made before without taking the record of another database's object of the same name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ed2425a29145cabaca905cc86529e3dfb7ff181e8c69795011217ecb3c12c147
semantic_inventory:
  - claim_key: CLAIM-D9876F6124D227F3
    claim_text: A link that kb_record or implementedBy makes to a schema object must reuse the symbol record of that name when the record's migration belongs to the object's kibi.schemas entry and to no other entry
    role: normative
    status: modeled
    span:
      start: 0
      end: 198
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-C7E3F206B7BA30F1
    claim_text: A deleted .sql migration belongs to every entry whose files patterns, less its exclude patterns, take in its path
    role: descriptive
    status: modeled
    span:
      start: 200
      end: 313
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-B5A3124EBBA614D0
    claim_text: When no such record exists, the link must make a new one
    role: condition
    status: modeled
    span:
      start: 315
      end: 371
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-2102353A4AEBBD3F
    claim_text: when several do, the link must be refused
    role: condition
    status: modeled
    span:
      start: 377
      end: 418
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-77C35B50A352564F
    claim_text: The linked record must name the migration that last changed the object's definition as the SQL plugin reports it, or the migration the link names when another entry runs that last one too
    role: normative
    status: modeled
    span:
      start: 420
      end: 607
    subjects:
      - kibi.schema_object.link
logic_claims:
  - CLAIM-D9876F6124D227F3
  - CLAIM-C7E3F206B7BA30F1
  - CLAIM-B5A3124EBBA614D0
  - CLAIM-2102353A4AEBBD3F
  - CLAIM-77C35B50A352564F
id: REQ-kibi-schema-object-link-record
type: req
required_evidence: tested
---
A link that kb_record or implementedBy makes to a schema object must reuse the symbol record of that name when the record's migration belongs to the object's kibi.schemas entry and to no other entry. A deleted .sql migration belongs to every entry whose files patterns, less its exclude patterns, take in its path. When no such record exists, the link must make a new one, and when several do, the link must be refused. The linked record must name the migration that last changed the object's definition as the SQL plugin reports it, or the migration the link names when another entry runs that last one too.

## Context

Migrations are added, and a squash replaces them, so a link has to find the record it made before without taking the record of another database's object of the same name.

## Source

> Maintainer decision, 2026-12-31, on which record a schema object link uses: "Approve this rule"
