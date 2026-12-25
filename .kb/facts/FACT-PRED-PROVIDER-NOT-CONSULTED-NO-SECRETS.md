---
title: A not-consulted note never shows secret values
status: active
fact_kind: predicate
predicate_name: provider_diagnostic_policy
predicate_namespace: kibi.capability
predicate_args:
  - provider_not_consulted_note
  - secret_values
  - deny
polarity: assert
canonical_key: provider_diagnostic_policy(provider_not_consulted_note,secret_values,deny)
claim_key: CLAIM-C371BAB25D316431
claim_text: The note about a provider that was not consulted must never show secret values
tags:
  - lane:ontology
  - predicate:plugins
  - predicate:diagnostics
origin:
  kind: agent
  recorded_at: '2026-12-25T09:23:40.736Z'
id: FACT-PRED-PROVIDER-NOT-CONSULTED-NO-SECRETS
type: fact
---
The note about a provider that was not consulted must never show secret values
