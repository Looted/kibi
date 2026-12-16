---
title: A firm edit left out of the review input or turned into a keeps verdict
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:12:28.728Z'
id: SCEN-NEG-kb-check-changed-return-one-kb-PLAN
type: scenario
---
Given an unreviewed firm edit missing from the plan, or a firm edit a review recorded as changing the rule that the plan marks keeps, the agent would overwrite the recorded verdict. packages/cli/tests/public/impact/firm-edit-review-plan.test.ts checks both.