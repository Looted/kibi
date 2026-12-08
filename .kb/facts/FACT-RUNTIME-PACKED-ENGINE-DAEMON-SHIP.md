---
title: Published runtime ships a resolvable engine daemon
status: active
tags:
  - lane:ontology
  - runtime
  - engine
  - packed
  - distribution
fact_kind: predicate
predicate_namespace: kibi.requirements
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.runtime.packaging
  - ships_self_contained_engine_daemon_entry_point
  - runtime_engine_client_resolves_without_nested_kibi_cli
canonical_key: logical_requirement_rule(kibi.runtime.packaging,ships_self_contained_engine_daemon_entry_point,runtime_engine_client_resolves_without_nested_kibi_cli)
polarity: assert
claim_key: CLAIM-6ACC7AFC3DBDD144
claim_text: The published @getkibi/runtime package MUST ship a self-contained engine daemon entry point that the runtime engine client resolves without a nested @getkibi/cli install
claim_span_start: 0
claim_span_end: 161
id: FACT-RUNTIME-PACKED-ENGINE-DAEMON-SHIP
type: fact
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
