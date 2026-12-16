---
title: kb_check asks for the reason a firm requirement lacks
status: active
expects: success
priority: must
tags:
  - reason
  - firm-edit
origin:
  kind: agent
  recorded_at: '2026-12-16T14:36:03.106Z'
id: SCEN-check-asks-missing-firm-reason
type: scenario
---
Given a firm requirement that records no reason and code that implements it, when kb_check covers an edit of that code (kibi check --staged, kibi check --changed, kb_check with changed, staged or sourceFiles), then it warns that no reason is recorded for the requirement, asks for the person's reason in their words or a note that they gave none, and names the kb_upsert that records it; the warning does not block the commit and the exit code is the one the check gives without it. packages/cli/tests/consumer/firm-reason-warning.test.ts, packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts and analyzer.mutation.test.ts exercise it.
