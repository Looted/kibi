---
title: How the engine decides that a request only reads the store.
status: active
fact_kind: subject
subject_key: kibi.engine.read_classification
canonical_key: req.engine_read_classification
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:33:32.927Z'
id: FACT-SUBJ-ENGINE-READ-CLASSIFICATION
type: fact
---
The decision, per engine request, whether it may run beside other reads: typed read methods qualify, and a query goal qualifies when every predicate it calls is on the list of read predicates. It is the safety rule behind concurrent reads, not the scheduler that acts on it (kibi.engine.read_write_queue) and not the read limits that bound a read's time (kibi.engine.read_limits).

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.