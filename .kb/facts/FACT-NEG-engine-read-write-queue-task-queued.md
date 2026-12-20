---
title: 'Violation: task queued without starts in queue order'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - task_queued
  - starts_in_queue_order
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,task_queued,starts_in_queue_order)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:59:04.199Z'
id: FACT-NEG-engine-read-write-queue-task-queued
type: fact
---
