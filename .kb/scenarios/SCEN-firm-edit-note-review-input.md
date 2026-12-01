---
title: A firm-edit note hands over the review input for the touched symbols
status: active
expects: success
tags:
  - hooks
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:47.551Z'
priority: should
id: SCEN-firm-edit-note-review-input
type: scenario
---
Given an edit inside a symbol that implements a current firm requirement, when the pre-edit hook of any harness writes its firm-edit note, then the note ends with the kb_review_firm_edit input naming that requirement, the file and the symbol, with the verdict and note left as placeholders for the agent. packages/agent-core/tests/decision-guard.test.ts and packages/claude/tests/hook-runner-paths.test.ts exercise it.
