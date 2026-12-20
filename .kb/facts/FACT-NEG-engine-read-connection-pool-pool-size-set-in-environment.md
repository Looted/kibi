---
title: 'Violation: pool size set in environment without zero runs every request alone'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - pool_size_set_in_environment
  - zero_runs_every_request_alone
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,pool_size_set_in_environment,zero_runs_every_request_alone)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:57.468Z'
id: FACT-NEG-engine-read-connection-pool-pool-size-set-in-environment
type: fact
---
