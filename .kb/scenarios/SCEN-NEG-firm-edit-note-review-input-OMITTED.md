---
title: A firm-edit note that leaves out a touched symbol's review input is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:50.063Z'
id: SCEN-NEG-firm-edit-note-review-input-OMITTED
type: scenario
---
Given a firm edit that touches two implementing symbols, when the note's kb_review_firm_edit input names only one of them, or prefills a verdict instead of leaving the placeholder for the agent, then the exact-text assertions in packages/agent-core/tests/decision-guard.test.ts and packages/claude/tests/hook-runner-paths.test.ts fail.
