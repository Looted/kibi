---
title: A kb_upsert schema rejection leaves no failing field unreported
status: active
fact_kind: property_value
subject_key: kibi.mcp.kb_upsert
property_key: unreported_failing_schema_fields
operator: eq
value_type: int
value_int: 0
tags:
  - cost
  - strict-modeling
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:37.748Z'
claim_key: CLAIM-B289DB75C932CCB0
claim_text: A kb_upsert whose entity or relationship fails the schema must report every failing field in one rejection, leaving out errors that only repeat another one (the branch error of a type restriction, a repeated unknown-property list, and a value error on a field the restriction says to remove)
text_ref: packages/cli/src/operations/mutation/validation.ts
id: FACT-kb-upsert-unreported-failing-schema-fields
type: fact
---
