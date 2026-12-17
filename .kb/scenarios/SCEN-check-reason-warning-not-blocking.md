---
title: The missing-reason warning does not block the commit
status: active
expects: success
priority: must
tags:
  - reason
  - firm-edit
origin:
  kind: agent
  recorded_at: '2026-12-16T17:00:31.187Z'
id: SCEN-check-reason-warning-not-blocking
type: scenario
---
Given a staged edit of code that implements a firm requirement with no recorded reason, when kibi check --staged or --changed reports the missing-reason warning, then the warning is not blocking and the exit code is the one the check gives without it, so the commit is judged on its other findings only. packages/cli/tests/consumer/firm-reason-warning.test.ts exercises it.
