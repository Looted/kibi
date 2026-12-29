---
title: SQL source proofs read the database the SQL plugin builds, or are refused
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, "Run migrations in the real database": "The SQL plugin runs them in embedded PostgreSQL or SQLite and proofs use that result. Without the plugin, or on MySQL, SQL proofs are refused."'
  recorded_at: '2026-12-29T05:04:51.338Z'
semantic_text: A SQL source proof must read the schema that the SQL plugin builds by running the migrations in embedded PostgreSQL or SQLite. A SQL source proof must be refused without the SQL plugin. A SQL source proof must be refused on MySQL.
rationale: Reason not stated
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f40f9622a3893a4861ed3eac8d1f4c4fa62de49d2ab720a9a766f02657374086
semantic_inventory:
  - claim_key: CLAIM-304418513ECC9AA2
    claim_text: A SQL source proof must read the schema that the SQL plugin builds by running the migrations in embedded PostgreSQL or SQLite
    role: normative
    status: modeled
    span:
      start: 0
      end: 125
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-5C3E7429A1EA7C8B
    claim_text: A SQL source proof must be refused without the SQL plugin
    role: normative
    status: modeled
    span:
      start: 127
      end: 184
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-368DC8A61541412A
    claim_text: A SQL source proof must be refused on MySQL
    role: normative
    status: modeled
    span:
      start: 186
      end: 229
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-304418513ECC9AA2
  - CLAIM-5C3E7429A1EA7C8B
  - CLAIM-368DC8A61541412A
id: REQ-kibi-sql-source-proofs
type: req
---
A SQL source proof must read the schema that the SQL plugin builds by running the migrations in embedded PostgreSQL or SQLite. A SQL source proof must be refused without the SQL plugin. A SQL source proof must be refused on MySQL.

## Context

Reason not stated

## Source

> Maintainer decision, 2026-12-25, "Run migrations in the real database": "The SQL plugin runs them in embedded PostgreSQL or SQLite and proofs use that result. Without the plugin, or on MySQL, SQL proofs are refused."

## Notes

Only the `postgresql` dialect is accepted. SQLite, which the statement allows, is not implemented yet: a `kibi.schemas` entry cannot name it.