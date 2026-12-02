---
title: A firm-edit review returns the commit gate's verdict and counts as the hook's check
status: active
expects: success
tags:
  - hooks
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:39.931Z'
priority: should
id: SCEN-firm-edit-review-carries-commit-gate-verdict
type: scenario
---
Given an agent that records a keeps receipt for its edit with kb_review_firm_edit, when the review writes the receipt, then its result carries the commit gate's verdict on the reviewed file, and the hooks of every harness stop asking for a kb_check on that file. packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts and the hook state tests exercise it.
