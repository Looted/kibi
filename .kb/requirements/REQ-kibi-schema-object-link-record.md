---
title: Which symbol record a schema object link uses
status: open
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-31T15:34:54.974Z'
semantic_text: A link to a schema object must reuse the symbol record of that name whose file belongs to the object's kibi.schemas entry alone, as a migration that it runs and no other entry does or a deleted .sql file whose path only its files and exclude patterns take in, and must be refused when several records do. When none does, the link must make a new record. The record must then name the migration that last changed the object, or the migration the link names when another entry runs that last one too.
rationale: Migrations are added, and a squash replaces them, so a link has to find the record it made before without taking the record of another database's object of the same name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 18db3efeaa820be6ca306a9e0baec34205157ee771c4d0f1627c4c0177240403
semantic_inventory:
  - claim_key: CLAIM-1F4414AE30C325ED
    claim_text: A link to a schema object must reuse the symbol record of that name whose file belongs to the object's kibi.schemas entry alone, as a migration that it runs and no other entry does or a deleted .sql file whose path only its files
    role: normative
    status: modeled
    span:
      start: 0
      end: 229
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-72F99624CB6A6A1C
    claim_text: exclude patterns take in, and must be refused when several records do
    role: normative
    status: modeled
    span:
      start: 234
      end: 303
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-64C381FAE7B2094B
    claim_text: When none does, the link must make a new record
    role: condition
    status: modeled
    span:
      start: 305
      end: 352
    subjects:
      - kibi.schema_object.link
  - claim_key: CLAIM-A3EF3B09934DE36A
    claim_text: The record must then name the migration that last changed the object, or the migration the link names when another entry runs that last one too
    role: normative
    status: modeled
    span:
      start: 354
      end: 497
    subjects:
      - kibi.schema_object.link
logic_claims:
  - CLAIM-1F4414AE30C325ED
  - CLAIM-72F99624CB6A6A1C
  - CLAIM-64C381FAE7B2094B
  - CLAIM-A3EF3B09934DE36A
id: REQ-kibi-schema-object-link-record
type: req
---
A link to a schema object must reuse the symbol record of that name whose file belongs to the object's kibi.schemas entry alone, as a migration that it runs and no other entry does or a deleted .sql file whose path only its files and exclude patterns take in, and must be refused when several records do. When none does, the link must make a new record. The record must then name the migration that last changed the object, or the migration the link names when another entry runs that last one too.

## Context

Migrations are added, and a squash replaces them, so a link has to find the record it made before without taking the record of another database's object of the same name.
