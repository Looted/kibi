---
title: A kb_record dry run that writes is refused
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T23:30:42.476Z'
id: SCEN-NEG-kb-record-dry-run-writes
type: scenario
---
Given a kb_record call with dryRun:true, when kb_record runs, then it writes nothing: no kb_upsert write, no kb_check, no file. record-execute.test.ts asserts no write call.
