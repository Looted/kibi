---
title: A write never overlaps a read and tasks never start out of order
status: active
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:47.431Z'
expects: error
id: SCEN-NEG-engine-read-write-queue
type: scenario
---
This is the failure side of the read and write queue: a write that started while a read ran, or a task that started before an earlier write ended, would let a reader see a half-written store. The read pool tests queue reads and writes together and check that no read overlaps a write and that every task starts in queue order.
