---
title: Reads run side by side on the pool and answer like serial reads
status: active
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-connection-pool was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:49.770Z'
priority: should
id: SCEN-engine-read-connection-pool
type: scenario
---
Given an engine with read connections
When many reads and writes are sent at once
Then reads overlap on different Prolog threads and every answer equals the answer the same request gets when run alone.
