---
title: Typed reads and goals of known read predicates run beside other reads
status: active
tags:
  - engine
  - concurrency
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-goal-classification was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:48.211Z'
priority: should
id: SCEN-engine-read-goal-classification
type: scenario
---
Given the engine's list of read predicates
When a typed read, a goal of known read predicates, a write and a goal that calls an unknown predicate are classified
Then the first two run beside other reads and the others run alone.
