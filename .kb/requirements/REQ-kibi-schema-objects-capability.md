---
title: The kibi.schema-objects.v1 capability is configured explicitly and its results are checked
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer decision, 2026-12-26, on the rules for how plugins hand schemas to Kibi: "Approve the three rules"'
  recorded_at: '2026-12-26T07:01:54.964Z'
semantic_text: Project configuration validation must accept only augment mode for the kibi.schema-objects.v1 capability. Project configuration validation must reject a kibi.schemas entry whose dialect Kibi does not read. A kibi.schema-objects.v1 result must name each object once, with a definition and one of the files the host passed.
rationale: A host that took a provider in another mode, read another dialect as Postgres or trusted a malformed snapshot could judge a migration against a schema that was never built.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4d6bdb4deeea980f5a708c0315506ac658a076dd5173010aaaec54984c08fa3c
semantic_inventory:
  - claim_key: CLAIM-52BC588D0F28D20C
    claim_text: Project configuration validation must accept only augment mode for the kibi.schema-objects.v1 capability
    role: normative
    status: modeled
    span:
      start: 0
      end: 104
    subjects:
      - kibi.schema_object.capability
  - claim_key: CLAIM-17F76E60DCB7E6B9
    claim_text: Project configuration validation must reject a kibi.schemas entry whose dialect Kibi does not read
    role: normative
    status: modeled
    span:
      start: 106
      end: 204
    subjects:
      - kibi.schema_object.capability
  - claim_key: CLAIM-33E071137EB37D45
    claim_text: A kibi.schema-objects.v1 result must name each object once, with a definition and one of the files the host passed
    role: normative
    status: modeled
    span:
      start: 206
      end: 320
    subjects:
      - kibi.schema_object.capability
logic_claims:
  - CLAIM-52BC588D0F28D20C
  - CLAIM-17F76E60DCB7E6B9
  - CLAIM-33E071137EB37D45
id: REQ-kibi-schema-objects-capability
type: req
---
Project configuration validation must accept only augment mode for the kibi.schema-objects.v1 capability. Project configuration validation must reject a kibi.schemas entry whose dialect Kibi does not read. A kibi.schema-objects.v1 result must name each object once, with a definition and one of the files the host passed.

## Context

A host that took a provider in another mode, read another dialect as Postgres or trusted a malformed snapshot could judge a migration against a schema that was never built.
