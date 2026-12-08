---
title: 'Predicate: exception_rule(kibi_cursor_launcher,consumer_scoped_resolution_with_exports_restricted_and_pnpm_layouts,active_package_manager_authorizes_outside_scope)'
status: active
text_ref: .kb/requirements/REQ-kibi-consumer-local-plugin-launcher-ontology-v1.md
tags:
  - lane:ontology
  - predicate-suggestion
  - predicate:exception
  - predicate:conditional
fact_kind: predicate
predicate_name: exception_rule
predicate_args:
  - kibi_cursor_launcher
  - consumer_scoped_resolution_with_exports_restricted_and_pnpm_layouts
  - active_package_manager_authorizes_outside_scope
canonical_key: exception_rule(kibi_cursor_launcher,consumer_scoped_resolution_with_exports_restricted_and_pnpm_layouts,active_package_manager_authorizes_outside_scope)
polarity: assert
claim_key: CLAIM-14BB77756C571429
claim_text: The launcher shall resolve that package through consumer-scoped Node package semantics, including exports-restricted and pnpm-style layouts, and shall reject packages outside consumer scope unless active package-manager semantics authorize them
id: FACT-PRED-27F6945747CB
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
