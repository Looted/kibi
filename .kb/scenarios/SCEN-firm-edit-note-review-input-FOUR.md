---
title: 'Four touched symbols: the note spells out all four entries without a count'
status: active
expects: success
tags:
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-12-01T21:58:43.084Z'
id: SCEN-firm-edit-note-review-input-FOUR
type: scenario
---
Given a firm edit touching four implementing symbols, when the note is built, then its review input spells out all four entries and adds no count of further symbols (packages/agent-core/tests/decision-guard.test.ts).
