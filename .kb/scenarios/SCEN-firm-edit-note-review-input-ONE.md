---
title: 'One touched symbol: the note spells out its single review entry'
status: active
expects: success
tags:
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-12-01T21:58:41.770Z'
id: SCEN-firm-edit-note-review-input-ONE
type: scenario
---
Given a firm edit touching one implementing symbol, when the note is built, then its review input holds exactly that symbol's entry with requirement id, source file and symbol filled and the verdict and note left as placeholders (packages/agent-core/tests/decision-guard.test.ts).
