---
title: 'Violation: typed read request without runs beside other reads'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_classification
  - typed_read_request
  - runs_beside_other_reads
canonical_key: logical_requirement_rule(kibi.engine.read_classification,typed_read_request,runs_beside_other_reads)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-goal-classification was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:36.087Z'
id: FACT-NEG-engine-read-goal-classification-typed-read-request
type: fact
subject_key: kibi.engine.read_classification
---
