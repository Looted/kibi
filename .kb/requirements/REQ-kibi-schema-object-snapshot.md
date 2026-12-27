---
title: The SQL schema reader runs migrations in a throwaway database and never returns a partial schema
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"'
  recorded_at: '2026-12-26T07:16:19.884Z'
semantic_text: The SQL schema reader must run the migrations in a throwaway in-memory database that opens no network connection. The SQL schema reader must report a migration that does not run as failed with its file and the database message instead of returning objects. The SQL schema reader must refuse a file that ends inside a transaction.
rationale: A schema read that guesses or stops halfway would let a change that removes what a rule asks for pass unnoticed.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9899e498698b0bf34075f724e754af5872ccf583292975f53a79326eb93549ff
semantic_inventory:
  - claim_key: CLAIM-EC89FFF2C0F99822
    claim_text: The SQL schema reader must run the migrations in a throwaway in-memory database that opens no network connection
    role: normative
    status: modeled
    span:
      start: 0
      end: 112
    subjects:
      - kibi.schema_object.snapshot
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-5D9D419D3B2D799B
    claim_text: The SQL schema reader must report a migration that does not run as failed with its file and the database message instead of returning objects
    role: normative
    status: modeled
    span:
      start: 114
      end: 255
    subjects:
      - kibi.schema_object.snapshot
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-595BEC3CEDC5E036
    claim_text: The SQL schema reader must refuse a file that ends inside a transaction
    role: normative
    status: modeled
    span:
      start: 257
      end: 328
    subjects:
      - kibi.schema_object.snapshot
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-EC89FFF2C0F99822
  - CLAIM-5D9D419D3B2D799B
  - CLAIM-595BEC3CEDC5E036
id: REQ-kibi-schema-object-snapshot
type: req
---
The SQL schema reader must run the migrations in a throwaway in-memory database that opens no network connection. The SQL schema reader must report a migration that does not run as failed with its file and the database message instead of returning objects. The SQL schema reader must refuse a file that ends inside a transaction.

## Context

A schema read that guesses or stops halfway would let a change that removes what a rule asks for pass unnoticed.

## Source

> Maintainer decision, 2026-12-25, on the rules for the SQL plugin: "Approve all of them"
