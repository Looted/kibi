---
title: A value REQ-kb-record-code-needs-symbol forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:11.463Z'
id: SCEN-NEG-record-code-needs-symbol
type: scenario
---
Given a kb_record call whose code names only a file, when kb_record runs, then it never links the requirement to the declaration it would have picked. record-execute.test.ts asserts no kb_upsert is made.
