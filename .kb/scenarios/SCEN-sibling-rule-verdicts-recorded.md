---
title: A verdict is recorded as a file and goes stale when the statement or the code changes
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T16:36:05.336Z'
tags:
  - commit-gate
  - sibling-rules
id: SCEN-sibling-rule-verdicts-recorded
type: scenario
---
Given a sibling rule of new code, when a sibling_holds verdict with a covering test, or a sibling_not_applicable verdict with a reason of six words or more, is recorded through kb_review_firm_edit, one file under .kb/sibling-reviews holds it, bound to the sibling's statement and the code; when either changes afterwards, the verdict is stale and the gate asks again.