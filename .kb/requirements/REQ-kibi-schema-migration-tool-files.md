---
title: The SQL schema reader reads and orders migration tool files as their tool does, or refuses them
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"'
  recorded_at: '2026-12-26T13:50:50.420Z'
semantic_text: The SQL schema reader must run only the Up sections of a goose, dbmate or sql-migrate file and refuse a file that its tool would reject or read another way. The SQL schema reader must refuse Flyway migration names that path order would run out of Flyway's order.
rationale: A migration read or ordered differently than its tool does builds a schema that never existed, and a rule would be judged against the wrong one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7d279cd69960bf12113927d4e6720e5a334151222ee597cf837e4e712a576a97
semantic_inventory:
  - claim_key: CLAIM-EF1DB6AF2A5B5066
    claim_text: The SQL schema reader must run only the Up sections of a goose, dbmate or sql-migrate file and refuse a file that its tool would reject or read another way
    role: normative
    status: modeled
    span:
      start: 0
      end: 155
    subjects:
      - kibi.schema_object.migration_tool_files
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-85630447EC57C16D
    claim_text: The SQL schema reader must refuse Flyway migration names that path order would run out of Flyway's order
    role: normative
    status: modeled
    span:
      start: 157
      end: 261
    subjects:
      - kibi.schema_object.migration_tool_files
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-EF1DB6AF2A5B5066
  - CLAIM-85630447EC57C16D
id: REQ-kibi-schema-migration-tool-files
type: req
---
The SQL schema reader must run only the Up sections of a goose, dbmate or sql-migrate file and refuse a file that its tool would reject or read another way. The SQL schema reader must refuse Flyway migration names that path order would run out of Flyway's order.

## Context

A migration read or ordered differently than its tool does builds a schema that never existed, and a rule would be judged against the wrong one.

## Source

> Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"
