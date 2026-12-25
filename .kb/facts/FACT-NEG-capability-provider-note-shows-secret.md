---
predicate_namespace: kibi.capability
predicate_name: provider_diagnostic_policy
fact_kind: predicate
polarity: deny
title: A provider failure shows the value of the secret it quotes
status: active
predicate_args:
  - provider_not_consulted_note
  - secret_values
  - deny
canonical_key: provider_diagnostic_policy(provider_not_consulted_note,secret_values,deny)
origin:
  kind: agent
  recorded_at: '2026-12-25T12:39:48.148Z'
id: FACT-NEG-capability-provider-note-shows-secret
type: fact
---
A provider failure shows the value of the secret it quotes.