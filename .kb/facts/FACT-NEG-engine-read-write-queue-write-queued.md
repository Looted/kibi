---
title: 'Violation: write queued without runs alone after earlier reads'
status: active
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - write_queued
  - runs_alone_after_earlier_reads
predicate_namespace: kibi.requirements
polarity: deny
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,write_queued,runs_alone_after_earlier_reads)
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:59:01.292Z'
id: FACT-NEG-engine-read-write-queue-write-queued
type: fact
---
