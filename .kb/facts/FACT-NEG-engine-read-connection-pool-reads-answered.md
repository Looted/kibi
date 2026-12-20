---
title: 'Violation: reads answered without on pool of prolog connections'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - reads_answered
  - on_pool_of_prolog_connections
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,reads_answered,on_pool_of_prolog_connections)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:54.837Z'
id: FACT-NEG-engine-read-connection-pool-reads-answered
type: fact
---
