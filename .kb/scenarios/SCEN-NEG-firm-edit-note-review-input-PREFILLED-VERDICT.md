---
title: A firm-edit note that prefills the verdict is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:34.853Z'
id: SCEN-NEG-firm-edit-note-review-input-PREFILLED-VERDICT
type: scenario
---
Given a firm edit, when the note's review input carries a verdict of keeps instead of a placeholder the agent must replace, then the exact-text assertion in packages/agent-core/tests/decision-guard.test.ts fails, because the note would judge the edit for the agent.
