---
title: A rename leaves requirement links on the old name
status: active
fact_kind: property_value
subject_key: kibi.symbol.links
property_key: links_follow_rename
operator: eq
value_type: bool
value_bool: false
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:30:06.391Z'
id: FACT-NEG-symbol-links-follow-rename
type: fact
---
A commit renames a linked function without changing its definition, and kibi sync leaves the symbol record on the old name, so the requirement is linked to nothing in the renamed code.
