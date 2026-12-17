---
title: A rejected kb_record, kb_upsert or kb_review_firm_edit lists every failing field and carries a retry input
status: active
expects: success
priority: must
tags:
  - agent-writes
  - mcp
  - cli
origin:
  kind: agent
  recorded_at: '2026-12-13T19:37:11.834Z'
id: SCEN-input-refusal-retry
type: scenario
---
Given a kb_review_firm_edit call with a blank note on one review, a symbol its requirement does not implement on another and no statementVersion on a third, when it is sent over MCP or the CLI JSON route, then one rejection lists all three and its retry input has a placeholder for the note, a placeholder listing the file's declarations for the symbol and the current statementVersion filled in. firm-edit-review.mutation.test.ts, input-recovery.test.ts and the MCP canonical-input suite exercise it.
