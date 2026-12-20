---
title: Typed reads and goals of known read predicates run beside other reads
status: active
priority: should
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:31.698Z'
id: SCEN-engine-read-goal-classification
type: scenario
---
Given the engine's list of read predicates
When a typed read, a goal of known read predicates, a write and a goal that calls an unknown predicate are classified
Then the first two run beside other reads and the others run alone.