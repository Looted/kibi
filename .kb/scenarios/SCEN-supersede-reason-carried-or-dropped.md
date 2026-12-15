---
title: A replacement carries or drops the reason of what it replaces
status: active
expects: success
priority: must
tags:
  - reason
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:04.449Z'
id: SCEN-supersede-reason-carried-or-dropped
type: scenario
---
Given a requirement that records a reason and a new requirement that supersedes it, when the new one is written, then its reason holds the earlier reason or the write cites the words that drop it. packages/cli/tests/consumer/supersede-reason.test.ts exercises kb_upsert and kb_record.
