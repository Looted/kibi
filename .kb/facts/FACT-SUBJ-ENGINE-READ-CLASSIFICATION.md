---
title: How the engine decides that a request only reads the store.
status: active
fact_kind: subject
subject_key: kibi.engine.read_classification
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:03:00.821Z'
id: FACT-SUBJ-ENGINE-READ-CLASSIFICATION
type: fact
---
The decision, per engine request, whether it may run beside other reads: typed read methods qualify, and a query goal qualifies when every predicate it calls is on the list of read predicates. It is the safety rule behind concurrent reads, not the scheduler that acts on it (kibi.engine.read_write_queue) and not the read limits that bound a read's time (kibi.engine.read_limits).

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer on 2026-12-20.
