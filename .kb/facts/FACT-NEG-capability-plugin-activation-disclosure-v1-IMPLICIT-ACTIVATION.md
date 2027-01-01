---
title: A capability plugin that is not bundled is installed in node_modules but not listed in package.json kibi.plugins
status: active
fact_kind: predicate
predicate_namespace: kibi.capability
predicate_name: capability_activation_source
predicate_args:
  - capability_plugin
  - package_json_kibi_plugins
  - explicit_only_except_bundled_search_plugins_unless_declined
polarity: deny
canonical_key: capability_activation_source(capability_plugin,package_json_kibi_plugins,explicit_only_except_bundled_search_plugins_unless_declined)
origin:
  kind: agent
  recorded_at: '2026-10-29T21:15:40.902Z'
id: FACT-NEG-capability-plugin-activation-disclosure-v1-IMPLICIT-ACTIVATION
type: fact
---
