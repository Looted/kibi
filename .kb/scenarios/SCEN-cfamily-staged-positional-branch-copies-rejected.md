---
title: Records that name the two branches of a function apart are rejected
status: active
expects: rejection
text_ref: packages/cli/tests/commands/check-staged-cfamily-branches.test.ts
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-27T10:16:59.214Z'
id: SCEN-cfamily-staged-positional-branch-copies-rejected
type: scenario
---
Given two symbol records that name a function by its position in each `#if` branch, when an edit to the function is staged, then the commit is rejected and the check names `f()` as the locator to record.