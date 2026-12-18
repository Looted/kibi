---
title: The schema 22 upgrade rewrites nothing and warns that older releases quarantine a test with case_witnesses
status: active
fact_kind: property_value
subject_key: kibi.proof_receipt.case_witnesses
property_key: schema_22_upgrade_notes_older_releases_quarantine_test
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-A1024887E565C930
claim_text: The schema 22 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 22 quarantine a test whose receipt carries case_witnesses
text_ref: packages/cli/src/commands/migrate.ts
origin:
  kind: agent
  recorded_at: '2026-12-17T18:37:57.814Z'
id: FACT-PROP-kibi-schema-22-case-witnesses
type: fact
---
The schema 22 upgrade writes nothing and its note says that Kibi releases before schema 22 reject a receipt that carries case_witnesses and quarantine its test.