---
title: A write never overlaps a read and tasks never start out of order
status: active
expects: error
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:59:05.438Z'
id: SCEN-NEG-engine-read-write-queue
type: scenario
---
This is the failure side of the read and write queue: a write that started while a read ran, or a task that started before an earlier write ended, would let a reader see a half-written store. The read pool tests queue reads and writes together and check that no read overlaps a write and that every task starts in queue order.