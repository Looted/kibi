---
title: A removed relationship comes back from a shard on the next sync
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:12:11.320Z'
id: SCEN-NEG-kb-upsert-removerelationships-remove-each-relationship-SHARDS
type: scenario
---
Given a relationship removed only from the store, the shard would still list it and the next sync would restore it. packages/cli/tests/consumer/batch-upsert-atomic.test.ts checks that the edge stays gone after a sync.