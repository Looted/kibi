---
title: 'Violation: task queued without starts in queue order'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - task_queued
  - starts_in_queue_order
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,task_queued,starts_in_queue_order)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:34.141Z'
id: FACT-NEG-engine-read-write-queue-task-queued
type: fact
subject_key: kibi.engine.read_write_queue
---
