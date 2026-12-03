---
title: 'Not in doubt: the review and the upsert notes stay as before'
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-03T21:36:01.143Z'
id: SCEN-NEG-firm-edit-doubt-leads
type: scenario
---
Given a firm requirement that is not in doubt, when an edit of its code is reviewed, then the review opens with what keeps means, as before, and no doubt line is added. packages/agent-core/tests/decision-guard.test.ts and packages/vibe/tests/guard.test.mjs exercise it.