---
title: A provider that was not consulted is named with its reason
status: active
fact_kind: predicate
predicate_name: provider_diagnostic_policy
predicate_namespace: kibi.capability
predicate_args:
  - provider_not_consulted_note
  - provider_and_reason
  - expose
polarity: assert
canonical_key: provider_diagnostic_policy(provider_not_consulted_note,provider_and_reason,expose)
claim_key: CLAIM-2BCD12F09194B1B6
claim_text: When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary
tags:
  - lane:ontology
  - predicate:plugins
  - predicate:diagnostics
origin:
  kind: agent
  recorded_at: '2026-12-25T09:23:38.966Z'
id: FACT-PRED-PROVIDER-NOT-CONSULTED-NAMED
type: fact
---
When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary
