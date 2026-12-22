---
title: 'Subject: kibi.bootstrap.offline_enrichment'
status: active
fact_kind: subject
subject_key: kibi.bootstrap.offline_enrichment
origin:
  kind: agent
  recorded_at: '2026-12-22T11:00:36.137Z'
id: FACT-SUBJ-kibi-bootstrap-offline-enrichment
type: fact
---
kibi.bootstrap.offline_enrichment is the kb_plan_bootstrap offline enrichment and provider-filtering pipeline in @getkibi/cli. It includes EXTERNAL_OFFLINE_ONLY_OPERATIONS, filterResolutionForOperation (which strips external capability bindings whose permissions.network is true on kb_plan_bootstrap), and enrichBootstrapWithOfflineSemantics (which applies active offline vocabulary, property, semantic-classifier, ontology-pack, and onboarding-harvester providers to bootstrap candidates and signals). It differs from online modeling advice on kb_model_requirement and kb_compile_intent.