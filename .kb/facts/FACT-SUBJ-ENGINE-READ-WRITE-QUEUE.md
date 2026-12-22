---
title: The queue that orders engine reads and writes.
status: active
fact_kind: subject
subject_key: kibi.engine.read_write_queue
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:02:59.184Z'
id: FACT-SUBJ-ENGINE-READ-WRITE-QUEUE
type: fact
---
The in-process scheduler that starts engine tasks: reads side by side up to the read connection count, a write alone after the tasks before it. It orders tasks only; it does not decide whether a request reads (kibi.engine.read_classification) and it does not own the connections (kibi.engine.read_concurrency).

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer on 2026-12-20.
