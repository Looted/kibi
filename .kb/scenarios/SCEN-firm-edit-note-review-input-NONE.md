---
title: 'No firm symbol touched: the note carries no review input'
status: active
expects: success
tags:
  - edge-case
origin:
  kind: agent
  recorded_at: '2026-12-01T21:58:40.416Z'
id: SCEN-firm-edit-note-review-input-NONE
type: scenario
---
Given an edit to a file whose firm requirements have no implementing symbol inside the edited lines, when the note is built, then firmReviewInput returns nothing and no review-input line is added (packages/agent-core/tests/decision-guard.test.ts).
