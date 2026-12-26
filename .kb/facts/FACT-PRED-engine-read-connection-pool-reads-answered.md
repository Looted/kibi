---
title: The engine answers reads on a pool of Prolog connections, four by default and fewer on a machine with fewer cores
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-48DA412D8896D885
claim_text: The engine answers reads on a pool of Prolog connections, four by default and fewer on a machine with fewer cores
text_ref: .kb/requirements/REQ-engine-read-connection-pool.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - reads_answered
  - on_pool_of_prolog_connections
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,reads_answered,on_pool_of_prolog_connections)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-connection-pool was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:40.913Z'
id: FACT-PRED-engine-read-connection-pool-reads-answered
type: fact
subject_key: kibi.engine.read_concurrency
---
