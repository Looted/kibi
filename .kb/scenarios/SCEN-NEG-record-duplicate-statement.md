---
title: A value REQ-kb-record-duplicate-statement forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:17.685Z'
id: SCEN-NEG-record-duplicate-statement
type: scenario
---
Given a kb_record call whose statement matches a current requirement, when kb_record runs, then no second requirement is recorded under a new id. record-execute.test.ts asserts no kb_upsert call.
