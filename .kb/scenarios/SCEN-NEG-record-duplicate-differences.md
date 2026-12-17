---
title: A value REQ-kb-record-duplicate-lists-differences forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:29.552Z'
id: SCEN-NEG-record-duplicate-differences
type: scenario
---
Given a duplicate kb_record call that carries a human quote the requirement lacks, when kb_record runs, then the result never reads as if the quote were recorded. record-execute.test.ts asserts notRecorded names it.
