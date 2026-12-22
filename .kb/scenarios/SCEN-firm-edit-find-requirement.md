---
title: 'REQ-kb-review-firm-edit-find-requirement: happy path'
status: active
expects: success
tags:
  - write-routes
origin:
  kind: agent
  recorded_at: '2026-12-20T01:34:48.754Z'
id: SCEN-firm-edit-find-requirement
type: scenario
---
Given a requirement whose document is under a file name that is not its id or in a lane sub-folder, when kb_review_firm_edit records a verdict for it, then the verdict is recorded. requirement-statements.mutation.test.ts and the awkward-point consumer suite run it.
