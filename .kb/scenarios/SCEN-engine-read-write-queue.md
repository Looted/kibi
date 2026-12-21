---
title: Reads share the engine while a write runs alone and later tasks wait for it
status: active
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-write-queue was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:46.638Z'
priority: should
id: SCEN-engine-read-write-queue
type: scenario
---
Given an engine with read connections
When several reads, then a write, then more reads are queued
Then the first reads run at the same time, the write starts when they end and runs alone, and the later reads start when the write ends, in the order they were queued.
