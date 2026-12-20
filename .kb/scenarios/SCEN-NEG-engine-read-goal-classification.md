---
title: A goal that writes or calls an unknown predicate never runs beside reads
status: active
expects: error
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan; pending maintainer approval
  recorded_at: '2026-12-19T20:01:38.576Z'
id: SCEN-NEG-engine-read-goal-classification
type: scenario
---
This is the failure side of the read classification: a goal that asserts, retracts, loads a module or calls a predicate nobody reviewed must not run while a reader may be looking at the same data. The classification tests check that such goals are classified as writes.