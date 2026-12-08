---
title: No host plugin builds file knowledge snippets outside the shared agent-core builder
status: active
tags:
  - lane:ontology
  - hooks
  - snippets
claim_key: CLAIM-5FFBE1398072DB69
claim_text: Every Kibi host plugin must build its file knowledge snippet with the shared @getkibi/agent-core snippet builder
text_ref: .kb/requirements/REQ-agent-core-edit-snippets.md
fact_kind: property_value
subject_key: kibi.host.edit_snippets
property_key: host_plugins_without_shared_snippet_builder
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-10-04T02:41:53.968Z'
id: FACT-PRED-edit-snippets-shared-builder
type: fact
case_waiver: 'A structural claim with no runtime refusal: nothing at run time can detect a host that bypasses the shared builder.'
case_waiver_approved_by: Piotr Franczyk
---
