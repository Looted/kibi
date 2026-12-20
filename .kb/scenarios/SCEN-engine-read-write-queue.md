---
title: Reads share the engine while a write runs alone and later tasks wait for it
status: active
priority: should
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T19:58:58.345Z'
id: SCEN-engine-read-write-queue
type: scenario
---
Given an engine with read connections
When several reads, then a write, then more reads are queued
Then the first reads run at the same time, the write starts when they end and runs alone, and the later reads start when the write ends, in the order they were queued.