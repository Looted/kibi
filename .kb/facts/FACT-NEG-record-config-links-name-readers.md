---
title: A configuration-only requirement names no reader
status: active
fact_kind: property_value
subject_key: kibi.requirement.code_links
property_key: config_only_links_name_readers
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:46:03.580Z'
id: FACT-NEG-record-config-links-name-readers
type: fact
---
A write leaves a requirement linked only to a settings object and its result says nothing about the functions that read those settings, so the code that applies the rule stays unlinked.
