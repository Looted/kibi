---
title: 'Violation: typed read request without runs beside other reads'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_classification
  - typed_read_request
  - runs_beside_other_reads
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_classification,typed_read_request,runs_beside_other_reads)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:33.953Z'
id: FACT-NEG-engine-read-goal-classification-typed-read-request
type: fact
---
