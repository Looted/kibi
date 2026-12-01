---
title: A kb_upsert rejected by the schema names every failing field at once, without errors that only repeat another
status: active
fact_kind: property_value
subject_key: mcp.kb_upsert
property_key: rejection_reports_every_schema_error
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-B289DB75C932CCB0
claim_text: A kb_upsert whose entity or relationship fails the schema must report every failing field in one rejection, leaving out errors that only repeat another one (the branch error of a type restriction, a repeated unknown-property list, and a value error on a field the restriction says to remove)
text_ref: packages/cli/src/operations/mutation/validation.ts
tags:
  - cost
  - strict-modeling
origin:
  kind: agent
  recorded_at: '2026-12-01T21:32:29.734Z'
id: FACT-kb-upsert-reports-every-schema-error
type: fact
---
