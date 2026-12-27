---
title: It runs a query goal beside other reads when the predicates the goal calls are known to read the store, and alone otherwise
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-B5CA309A3B816D95
claim_text: It runs a query goal beside other reads when the predicates the goal calls are known to read the store, and alone otherwise
text_ref: .kb/requirements/REQ-engine-read-goal-classification.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_classification
  - query_goal_with_known_read_predicates
  - runs_beside_other_reads_else_alone
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_classification,query_goal_with_known_read_predicates,runs_beside_other_reads_else_alone)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-goal-classification was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:37.063Z'
id: FACT-PRED-engine-read-goal-classification-query-goal-with-known-read-predicates
type: fact
subject_key: kibi.engine.read_classification
---
