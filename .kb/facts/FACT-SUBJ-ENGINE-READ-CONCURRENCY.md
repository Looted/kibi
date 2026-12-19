---
title: Concurrent engine reads over framed Prolog connections
status: active
fact_kind: subject
subject_key: kibi.engine.read_concurrency
canonical_key: req.engine_read_concurrency
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:30:36.731Z'
id: FACT-SUBJ-ENGINE-READ-CONCURRENCY
type: fact
---
How the engine's Prolog process serves several queries at once: the framed query protocol, the read connection pool, the read and write queue and the classification of goals as reads.

## Context
Part of the concurrent Prolog engine step of the kibi check speed plan. Reason not stated by a requester.