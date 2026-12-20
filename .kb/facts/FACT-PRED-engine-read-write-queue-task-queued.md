---
title: Tasks start in the order they were queued
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-A11EE0EB9F6BE30A
claim_text: Tasks start in the order they were queued
text_ref: .kb/requirements/REQ-engine-read-write-queue.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - task_queued
  - starts_in_queue_order
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,task_queued,starts_in_queue_order)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:58:55.746Z'
id: FACT-PRED-engine-read-write-queue-task-queued
type: fact
---
