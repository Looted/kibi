---
title: A link a sync moves with a renamed declaration goes unreported
status: active
fact_kind: property_value
subject_key: kibi.symbol.links
property_key: moved_links_not_reported
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:38:41.792Z'
id: FACT-NEG-symbol-links-follow-rename-count
type: fact
---
A commit renames a linked function without changing its definition, and kibi sync moves the symbol record to the new name without reporting that it did, so nobody sees which links moved.
