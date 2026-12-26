---
title: 'Violation: task queued after write without starts when write ends'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - task_queued_after_write
  - starts_when_write_ends
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,task_queued_after_write,starts_when_write_ends)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:32.207Z'
id: FACT-NEG-engine-read-write-queue-task-queued-after-write
type: fact
subject_key: kibi.engine.read_write_queue
---
