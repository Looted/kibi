---
title: A firm-edit review asks for the reason a firm requirement lacks
status: active
expects: success
priority: must
tags:
  - reason
  - firm-edit
origin:
  kind: agent
  recorded_at: '2026-12-16T06:45:38.944Z'
id: SCEN-firm-edit-review-asks-missing-reason
type: scenario
---
Given a firm requirement that records no reason and code that implements it, when an agent reviews an edit of that code with kb_review_firm_edit, then the first line of the result and its first next action ask the agent to record the reason the person gave as why, in their words, or to say they gave none; with a mix of requirements, only those without a reason are named. packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts, other-rules-results.test.ts and consumer/firm-edit-review.test.ts exercise it.