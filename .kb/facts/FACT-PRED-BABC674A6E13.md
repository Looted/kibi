---
title: 'Predicate: plugin_launcher_contract(kibi_cursor_launcher,dependency_runtime_resolution,consumer_project_local_kibi_mcp_only_without_download_global_or_plugin_local_runtime)'
status: active
text_ref: .kb/requirements/REQ-cursor-consumer-local-mcp-launcher-v1.md
tags:
  - lane:ontology
  - predicate-suggestion
  - predicate:ontology
  - predicate:strict-semantics
  - predicate:plugin
  - predicate:launcher
fact_kind: predicate
predicate_name: plugin_launcher_contract
predicate_args:
  - kibi_cursor_launcher
  - dependency_runtime_resolution
  - consumer_project_local_kibi_mcp_only_without_download_global_or_plugin_local_runtime
canonical_key: plugin_launcher_contract(kibi_cursor_launcher,dependency_runtime_resolution,consumer_project_local_kibi_mcp_only_without_download_global_or_plugin_local_runtime)
polarity: assert
claim_key: CLAIM-9B4656CA7057BC0F
claim_text: The published Cursor plugin must resolve and execute the consumer project's project-local @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) without downloading packages or using a global or plugin-local runtime
id: FACT-PRED-BABC674A6E13
type: fact
predicate_namespace: kibi.launcher
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
