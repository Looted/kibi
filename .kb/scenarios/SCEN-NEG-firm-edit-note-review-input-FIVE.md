---
title: A firm-edit note that spells out more than four review entries is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:58:44.271Z'
id: SCEN-NEG-firm-edit-note-review-input-FIVE
type: scenario
---
Given a firm edit touching six implementing symbols, when the note's review input spells out five or more entries instead of four plus a count of the rest, then the four-entry assertion in packages/agent-core/tests/decision-guard.test.ts fails.
