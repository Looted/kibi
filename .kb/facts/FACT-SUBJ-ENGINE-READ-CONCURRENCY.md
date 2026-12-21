---
title: Concurrent engine reads over framed Prolog connections
status: active
fact_kind: subject
subject_key: kibi.engine.read_concurrency
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:03:02.138Z'
id: FACT-SUBJ-ENGINE-READ-CONCURRENCY
type: fact
---
How the engine's Prolog process serves several queries at once: the framed query protocol, the read connection pool, the read and write queue and the classification of goals as reads.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer on 2026-12-20.
