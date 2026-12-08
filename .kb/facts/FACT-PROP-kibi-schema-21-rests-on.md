---
title: The schema 21 upgrade rewrites nothing and warns that older releases drop rests_on
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: schema_21_upgrade_notes_older_releases_drop_field
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-66645F7AE7A21985
claim_text: The schema 21 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 21 drop rests_on
text_ref: packages/cli/src/commands/migrate.ts
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:14.094Z'
id: FACT-PROP-kibi-schema-21-rests-on
type: fact
---
The schema 21 upgrade writes nothing and its note says that Kibi releases before schema 21 drop rests_on when they rewrite a requirement.