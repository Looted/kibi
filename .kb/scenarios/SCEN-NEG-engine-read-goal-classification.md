---
title: A goal that writes or calls an unknown predicate never runs beside reads
status: active
tags:
  - negative-path
origin:
  kind: agent
  ref: Phase 3 of the kibi check speed plan (concurrent Prolog engine); the governing requirement REQ-engine-read-goal-classification was approved by the maintainer on 2026-12-20.
  approved_by: maintainer
  recorded_at: '2026-12-20T13:04:49.003Z'
expects: error
id: SCEN-NEG-engine-read-goal-classification
type: scenario
---
This is the failure side of the read classification: a goal that asserts, retracts, loads a module or calls a predicate nobody reviewed must not run while a reader may be looking at the same data. The classification tests check that such goals are classified as writes.
