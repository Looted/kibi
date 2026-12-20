---
title: 'Violation: task queued after write without starts when write ends'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - task_queued_after_write
  - starts_when_write_ends
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,task_queued_after_write,starts_when_write_ends)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:59:02.718Z'
id: FACT-NEG-engine-read-write-queue-task-queued-after-write
type: fact
---
