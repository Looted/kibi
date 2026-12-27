---
title: The SQL schema reader reports tables, columns and foreign keys as data
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"'
  recorded_at: '2026-12-26T07:16:59.124Z'
semantic_text: The SQL schema reader must report each table, column and foreign key as data with the table schema and name, the column name, whether it is nullable, whether it has a default, and the referenced table and columns.
rationale: A host that had to take a table or a column out of a name or a definition would judge a rule against whatever its parsing guessed.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 91dd792848849ad84856cf04d28fec9797bff02e450bd2915c565af193a1be47
semantic_inventory:
  - claim_key: CLAIM-88F4FD883889F6FD
    claim_text: The SQL schema reader must report each table, column and foreign key as data with the table schema and name, the column name, whether it is nullable, whether it has a default, and the referenced table and columns
    role: normative
    status: modeled
    span:
      start: 0
      end: 212
    subjects:
      - kibi.schema_object.data
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-88F4FD883889F6FD
id: REQ-kibi-schema-object-data
type: req
---
The SQL schema reader must report each table, column and foreign key as data with the table schema and name, the column name, whether it is nullable, whether it has a default, and the referenced table and columns.

## Context

A host that had to take a table or a column out of a name or a definition would judge a rule against whatever its parsing guessed.

## Source

> Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"
