---
predicate_namespace: kibi.capability
predicate_name: provider_diagnostic_policy
fact_kind: predicate
polarity: deny
title: A skipped or failed provider is left out of the answer
status: active
predicate_args:
  - provider_not_consulted_note
  - provider_and_reason
  - expose
canonical_key: provider_diagnostic_policy(provider_not_consulted_note,provider_and_reason,expose)
origin:
  kind: agent
  recorded_at: '2026-12-25T12:39:26.203Z'
id: FACT-NEG-capability-provider-dropped-without-reason
type: fact
---
A skipped or failed provider is left out of the answer.