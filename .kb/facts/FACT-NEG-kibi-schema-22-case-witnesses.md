---
title: The schema 22 upgrade rewrites files or does not warn about older releases
status: active
fact_kind: property_value
subject_key: kibi.proof_receipt.case_witnesses
property_key: schema_22_upgrade_notes_older_releases_quarantine_test
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T18:38:00.309Z'
id: FACT-NEG-kibi-schema-22-case-witnesses
type: fact
---
A project upgrades to schema 22 and the upgrade rewrites its files, or its note does not say that older Kibi releases quarantine a test whose receipt carries case_witnesses, so a teammate on an older release finds tests quarantined without knowing why.