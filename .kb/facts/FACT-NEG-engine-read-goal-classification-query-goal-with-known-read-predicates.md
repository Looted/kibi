---
title: 'Violation: query goal with known read predicates without runs beside other reads else alone'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_classification
  - query_goal_with_known_read_predicates
  - runs_beside_other_reads_else_alone
canonical_key: logical_requirement_rule(kibi.engine.read_classification,query_goal_with_known_read_predicates,runs_beside_other_reads_else_alone)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-goal-classification was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:38.041Z'
id: FACT-NEG-engine-read-goal-classification-query-goal-with-known-read-predicates
type: fact
subject_key: kibi.engine.read_classification
---
