---
title: The schema 23 upgrade rewrites nothing and warns that older releases ignore domain_source
status: active
fact_kind: property_value
subject_key: kibi.domain_coverage
property_key: schema_23_upgrade_notes_older_releases_ignore_domain_source
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-D5D87CE68D49DDBD
claim_text: The schema 23 upgrade must say in its note that Kibi releases before schema 23 ignore domain_source and check nothing
text_ref: packages/cli/src/commands/migrate.ts
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:36.958Z'
id: FACT-PROP-kibi-schema-23-domain-coverage
type: fact
---
The schema 23 upgrade writes nothing and its note says that Kibi releases before schema 23 ignore domain_source and check nothing.
