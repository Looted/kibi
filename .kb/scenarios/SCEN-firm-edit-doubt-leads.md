---
title: A firm requirement in doubt leads the firm-edit review, before keeps
status: active
expects: success
priority: should
tags:
  - firmness
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-03T21:36:16.093Z'
id: SCEN-firm-edit-doubt-leads
type: scenario
---
Given a firm requirement that is in doubt (recorded as contradicted, or its code changed after the change it records), when an edit of its code is reviewed, then the firm-edit review on every host and the Vibe pre-edit hold first name the doubt and say that the verdict is contradicted, not keeps, when the code before the edit already says otherwise, even when the edit agrees with the record; only then do they say what keeps means. packages/agent-core/tests/decision-guard.test.ts and packages/vibe/tests/guard.test.mjs exercise it.