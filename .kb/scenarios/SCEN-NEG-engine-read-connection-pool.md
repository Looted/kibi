---
title: A lost connection or a read racing a write never changes an answer
status: active
expects: error
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:02:00.885Z'
id: SCEN-NEG-engine-read-connection-pool
type: scenario
---
This is the failure side of the read pool: a connection thread that dies, or a read that runs while a write commits, must not give the caller a half-written or missing answer. The pool tests kill a connection thread and mix writes into parallel reads, and check that answers stay whole and the pool keeps serving.