---
title: A dry-run review counted as an impact check is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:33:36.187Z'
id: SCEN-NEG-firm-edit-review-carries-commit-gate-verdict-DRY-RUN
type: scenario
---
Given a kb_review_firm_edit call with dryRun:true, which writes no receipt and runs no gate, when a hook counts it as the impact check of the reviewed files, then the dry-run assertions in packages/agent-core/tests/kb-mcp-tools.test.ts and packages/claude/tests/kb-tools.test.ts fail.
