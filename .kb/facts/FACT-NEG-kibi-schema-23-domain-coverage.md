---
title: The schema 23 upgrade does not warn about older releases
status: active
fact_kind: property_value
subject_key: kibi.domain_coverage
property_key: schema_23_upgrade_notes_older_releases_ignore_domain_source
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:42.260Z'
id: FACT-NEG-kibi-schema-23-domain-coverage
type: fact
---
A project upgrades to schema 23 and the upgrade prints no note about older Kibi releases, so a teammate on an older release commits a code change that the requirement's domain would have refused without knowing why.
