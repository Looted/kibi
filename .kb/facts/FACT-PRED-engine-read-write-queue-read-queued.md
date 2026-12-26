---
title: The engine queue runs a read beside other reads, up to the number of read connections
status: active
tags:
  - lane:ontology
  - engine
  - concurrency
claim_key: CLAIM-123EBA4B9137E4D0
claim_text: The engine queue runs a read beside other reads, up to the number of read connections
text_ref: .kb/requirements/REQ-engine-read-write-queue.md
fact_kind: predicate
predicate_name: logical_requirement_rule
predicate_args:
  - kibi.engine.read_write_queue
  - read_queued
  - runs_beside_other_reads_up_to_read_connections
polarity: assert
canonical_key: logical_requirement_rule(kibi.engine.read_write_queue,read_queued,runs_beside_other_reads_up_to_read_connections)
predicate_namespace: kibi.requirements
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:27.467Z'
id: FACT-PRED-engine-read-write-queue-read-queued
type: fact
subject_key: kibi.engine.read_write_queue
---
