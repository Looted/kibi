---
title: The environment sets the pool size, and zero runs requests alone
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-BA7E674DB3D9366A
claim_text: The environment sets the pool size, and zero runs requests alone
text_ref: .kb/requirements/REQ-engine-read-connection-pool.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_concurrency
  - pool_size_set_in_environment
  - zero_runs_every_request_alone
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_concurrency,pool_size_set_in_environment,zero_runs_every_request_alone)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-connection-pool was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:42.824Z'
id: FACT-PRED-engine-read-connection-pool-pool-size-set-in-environment
type: fact
subject_key: kibi.engine.read_concurrency
---
