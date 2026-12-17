---
title: A value REQ-kb-record-accepts-stated-shapes forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:05.381Z'
id: SCEN-NEG-record-stated-shapes
type: scenario
---
Given a kb_record call whose alias disagrees with its canonical field (origin.ref beside a different quote, or rationale beside a different why), when kb_record runs, then it is refused and not read as either. The same suites exercise it.
