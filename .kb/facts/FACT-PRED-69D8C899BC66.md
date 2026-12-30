---
title: 'Predicate: capability_activation_source(capability_plugin,package_json_kibi_plugins,explicit_only_except_bundled_search_plugins_unless_declined)'
status: active
text_ref: .kb/requirements/REQ-capability-plugin-activation-disclosure-v1.md
tags:
  - lane:ontology
  - predicate-suggestion
  - predicate:ontology
  - predicate:plugins
  - predicate:activation
fact_kind: predicate
predicate_name: capability_activation_source
predicate_args:
  - capability_plugin
  - package_json_kibi_plugins
  - explicit_only_except_bundled_search_plugins_unless_declined
canonical_key: capability_activation_source(capability_plugin,package_json_kibi_plugins,explicit_only_except_bundled_search_plugins_unless_declined)
polarity: assert
claim_key: CLAIM-8106A383E3018577
claim_text: A capability plugin must be activated only from explicit package.json kibi.plugins configuration, except the bundled search hints and search rerank plugins, which are on unless the project declines them
id: FACT-PRED-69D8C899BC66
type: fact
predicate_namespace: kibi.capability
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
