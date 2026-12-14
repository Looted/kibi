---
title: 'REQ-kb-record-duplicate-lists-differences: happy path'
status: active
expects: success
priority: must
tags:
  - capture
  - agent-writes
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:28.281Z'
id: SCEN-record-duplicate-differences
type: scenario
---
Given a current agent requirement and a kb_record call with its statement, a human saidBy and quote, another reason, code and a test it does not link, when kb_record runs, then nothing is written, notRecorded lists each difference, nextActions holds one kb_upsert that records the code, test and reason, and approvalsNeeded asks the person whether the requirement is firm now. record-execute.test.ts exercises it.
