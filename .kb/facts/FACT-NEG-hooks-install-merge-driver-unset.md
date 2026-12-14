---
title: A routed checkout that kibi hooks install leaves without a merge driver
status: active
fact_kind: property_value
subject_key: kibi.hooks_install.merge_driver
property_key: routed_checkouts_left_without_driver
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:36.578Z'
id: FACT-NEG-hooks-install-merge-driver-unset
type: fact
---
kibi hooks install runs, .gitattributes sends .kb/symbols.yaml to merge=kibi, and merge.kibi.driver is still unset, so manifest merges fall back to line conflicts.