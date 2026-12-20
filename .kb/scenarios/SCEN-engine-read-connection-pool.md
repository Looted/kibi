---
title: Reads run side by side on the pool and answer like serial reads
status: active
priority: should
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:52.507Z'
id: SCEN-engine-read-connection-pool
type: scenario
---
Given an engine with read connections
When many reads and writes are sent at once
Then reads overlap on different Prolog threads and every answer equals the answer the same request gets when run alone.