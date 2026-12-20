---
title: 'Violation: query goal with known read predicates without runs beside other reads else alone'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_classification
  - query_goal_with_known_read_predicates
  - runs_beside_other_reads_else_alone
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_classification,query_goal_with_known_read_predicates,runs_beside_other_reads_else_alone)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:35.629Z'
id: FACT-NEG-engine-read-goal-classification-query-goal-with-known-read-predicates
type: fact
---
