---
title: A pair review against a requirement in doubt says so on kb_upsert
status: active
expects: success
priority: should
tags:
  - firmness
  - pair-review
origin:
  kind: agent
  recorded_at: '2026-12-03T21:36:45.182Z'
id: SCEN-pair-review-partner-doubt
type: scenario
---
Given a requirement whose pair review names a partner that is in doubt, when it is written with kb_upsert, then the result notes pair-review-partner-in-doubt with the reason and tells the writer to show the person the doubt and the change and ask whether the partner still holds before they approve the verdict. packages/cli/tests/public/operations/pair-review-doubt.test.ts exercises it.