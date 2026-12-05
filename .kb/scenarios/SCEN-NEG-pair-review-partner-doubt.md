---
title: 'Not in doubt: the review and the upsert notes stay as before'
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-03T21:36:33.331Z'
id: SCEN-NEG-pair-review-partner-doubt
type: scenario
---
Given a requirement whose pair review names partners that are not in doubt, when it is written with kb_upsert, then no pair-review-partner-in-doubt note is added. packages/cli/tests/public/operations/pair-review-doubt.test.ts exercises it.