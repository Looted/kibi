---
title: The schema 21 upgrade rewrites files or does not warn about older releases
status: active
fact_kind: property_value
subject_key: kibi.requirement.rests_on
property_key: schema_21_upgrade_notes_older_releases_drop_field
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T18:32:16.728Z'
id: FACT-NEG-kibi-schema-21-rests-on
type: fact
---
A project upgrades to schema 21 and the upgrade rewrites its files, or its note does not say that older Kibi releases drop rests_on, so a teammate on an older release silently loses the assumptions.