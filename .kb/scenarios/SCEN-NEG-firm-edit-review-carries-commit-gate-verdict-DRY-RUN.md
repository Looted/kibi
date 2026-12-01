---
title: A receipt-writing review that hooks do not count as the impact check is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-01T21:56:52.746Z'
id: SCEN-NEG-firm-edit-review-carries-commit-gate-verdict-DRY-RUN
type: scenario
---
Given a kb_review_firm_edit call that wrote receipts, when a harness's hooks do not count it as the impact check of the reviewed files and still ask for kb_check (or count a dryRun:true call, which writes no receipt and runs no gate), then the hook-state assertions in packages/agent-core/tests/kb-mcp-tools.test.ts, packages/claude/tests/kb-tools.test.ts and the other harnesses' hook-state tests fail.
