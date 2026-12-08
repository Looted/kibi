---
title: 'Predicate: dependency_resolution_policy(kibi_cursor_launcher,kibi_mcp,consumer_local,no_download)'
status: active
text_ref: .kb/requirements/REQ-kibi-consumer-local-plugin-launcher-ontology-v1.md
tags:
  - lane:ontology
  - predicate-suggestion
  - predicate:dependency
  - predicate:resolution
  - predicate:policy
fact_kind: predicate
predicate_name: dependency_resolution_policy
predicate_args:
  - kibi_cursor_launcher
  - kibi_mcp
  - consumer_local
  - no_download
canonical_key: dependency_resolution_policy(kibi_cursor_launcher,kibi_mcp,consumer_local,no_download)
polarity: assert
claim_key: CLAIM-C1C7024B15503BD1
claim_text: A published Cursor plugin shall resolve and run only the @getkibi/mcp package (or a kibi-mcp package installed before the move to the @getkibi scope) installed in the consumer project, without downloading packages or consulting global or plugin-local runtimes
id: FACT-PRED-D5B9A3D96F2D
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
