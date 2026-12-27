---
title: kb_upsert reports every schema error of an entity or relationship in one rejection
status: open
priority: should
required_evidence: tested
tags:
  - mcp
  - kb_upsert
  - cost
semantic_text: A kb_upsert whose entity or relationship fails the schema must report every failing field in one rejection, leaving out errors that only repeat another one (the branch error of a type restriction, a repeated unknown-property list, and a value error on a field the restriction says to remove).
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-01, approving the write-path cost statements as worded: "Approve both as worded" (decision card, 21:19Z). Requested as: "if we can reduce the cost by being smart about doing things, that''s fine. But if we are cutting cost while also cutting precision, then I would be careful there."'
  recorded_at: '2026-12-01T21:31:42.425Z'
rationale: 'The schema validator stopped at the first error, so an agent fixing a rejected write learned one missing field per call. In the Nov 26 benchmark rerun one requirement took five kb_upsert calls: claim_text missing, then span, then the inventory version, then the source field. Reporting every failing field at once removes those retries without accepting anything the schema refused before. Errors that only restate another one are left out so the rejection stays readable.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b14ebad6ebf2250ac307fa5ffe76e56d0dd3714e450a55bbe8e42ee74d6e3679
semantic_inventory:
  - claim_key: CLAIM-B289DB75C932CCB0
    claim_text: A kb_upsert whose entity or relationship fails the schema must report every failing field in one rejection, leaving out errors that only repeat another one (the branch error of a type restriction, a repeated unknown-property list, and a value error on a field the restriction says to remove)
    role: normative
    status: modeled
    span:
      start: 0
      end: 291
    subjects:
      - kibi.mcp.kb_upsert
logic_claims:
  - CLAIM-B289DB75C932CCB0
id: REQ-kb-upsert-reports-every-schema-error
type: req
---
A kb_upsert whose entity or relationship fails the schema must report every failing field in one rejection, leaving out errors that only repeat another one (the branch error of a type restriction, a repeated unknown-property list, and a value error on a field the restriction says to remove).

## Context

The schema validator stopped at the first error, so an agent fixing a rejected write learned one missing field per call. In the Nov 26 benchmark rerun one requirement took five kb_upsert calls: claim_text missing, then span, then the inventory version, then the source field. Reporting every failing field at once removes those retries without accepting anything the schema refused before. Errors that only restate another one are left out so the rejection stays readable.

## Source

> Maintainer decision, 2026-12-01, approving the write-path cost statements as worded: "Approve both as worded" (decision card, 21:19Z). Requested as: "if we can reduce the cost by being smart about doing things, that's fine. But if we are cutting cost while also cutting precision, then I would be careful there."
