---
title: 'Violation: read queued without runs beside other reads up to read connections'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - read_queued
  - runs_beside_other_reads_up_to_read_connections
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,read_queued,runs_beside_other_reads_up_to_read_connections)
predicate_namespace: kibi.requirements
polarity: deny
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:28.409Z'
id: FACT-NEG-engine-read-write-queue-read-queued
type: fact
subject_key: kibi.engine.read_write_queue
---
