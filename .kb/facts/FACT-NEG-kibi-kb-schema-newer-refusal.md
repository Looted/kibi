---
title: Kibi reads part of a newer knowledge base or quarantines what it cannot parse
status: active
fact_kind: property_value
subject_key: kibi.kb_schema.newer_refusal
property_key: surfaces_refusing_newer_schema_with_upgrade_message
operator: eq
value_type: set
value_set:
  - unguarded_surface
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T12:38:46.980Z'
id: FACT-NEG-kibi-kb-schema-newer-refusal
type: fact
---
A Kibi meets a manifest with a newer schema and carries on: it reads part of the knowledge base or quarantines the records it cannot parse, and never tells the person to upgrade.