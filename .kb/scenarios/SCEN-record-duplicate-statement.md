---
title: A kb_record statement that matches a current requirement returns it and writes nothing
status: active
expects: success
priority: must
tags:
  - capture
  - agent-writes
origin:
  kind: agent
  recorded_at: '2026-12-13T19:39:16.693Z'
id: SCEN-record-duplicate-statement
type: scenario
---
Given a current requirement whose statement differs from the call's only in case, spacing and a closing period, when kb_record is called with that statement, then it returns that requirement with status already_recorded and calls neither kb_upsert nor kb_check. record-execute.test.ts exercises it.
