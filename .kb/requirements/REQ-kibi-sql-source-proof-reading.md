---
title: A SQL source proof reads one whole schema entry and names tables by schema
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-27, on how SQL proofs choose and name what they read: "Approve the four rules"'
  recorded_at: '2026-12-29T05:05:40.589Z'
semantic_text: A SQL source proof must run all the migrations of the one kibi.schemas entry that covers the files of the claim. A SQL source proof must be refused when no single kibi.schemas entry covers the files of the claim. A SQL source proof must be refused when the migrations leave no table. A SQL source proof must name a table outside the public schema with its schema.
rationale: A part of the migrations builds another schema than the database has, a schema without a table would satisfy every claim about what it must not hold, and two tables of one name must stay apart.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 75d9c0fd4273949d697ab7e0747b07974e816660a20b1c6a5d8d42800a15c7c4
semantic_inventory:
  - claim_key: CLAIM-49D6CE365D60ADBA
    claim_text: A SQL source proof must run all the migrations of the one kibi.schemas entry that covers the files of the claim
    role: normative
    status: modeled
    span:
      start: 0
      end: 111
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-8451874BD338BEE0
    claim_text: A SQL source proof must be refused when no single kibi.schemas entry covers the files of the claim
    role: normative
    status: modeled
    span:
      start: 113
      end: 211
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-3C6293CD5996777D
    claim_text: A SQL source proof must be refused when the migrations leave no table
    role: normative
    status: modeled
    span:
      start: 213
      end: 282
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
  - claim_key: CLAIM-BB5EDBC1FB3F3C4B
    claim_text: A SQL source proof must name a table outside the public schema with its schema
    role: normative
    status: modeled
    span:
      start: 284
      end: 362
    subjects:
      - kibi.source_proof.sql
    reason: Grounded by the linked fact with this claim key.
logic_claims:
  - CLAIM-49D6CE365D60ADBA
  - CLAIM-8451874BD338BEE0
  - CLAIM-3C6293CD5996777D
  - CLAIM-BB5EDBC1FB3F3C4B
id: REQ-kibi-sql-source-proof-reading
type: req
---
A SQL source proof must run all the migrations of the one kibi.schemas entry that covers the files of the claim. A SQL source proof must be refused when no single kibi.schemas entry covers the files of the claim. A SQL source proof must be refused when the migrations leave no table. A SQL source proof must name a table outside the public schema with its schema.

## Context

A part of the migrations builds another schema than the database has, a schema without a table would satisfy every claim about what it must not hold, and two tables of one name must stay apart.

## Source

> Maintainer decision, 2026-12-27, on how SQL proofs choose and name what they read: "Approve the four rules"
