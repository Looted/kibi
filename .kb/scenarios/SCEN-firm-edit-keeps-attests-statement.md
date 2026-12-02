---
title: An agent records keeps only after Kibi showed it the requirement's full statement
status: active
expects: success
priority: must
tags:
  - firmness
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-02T12:14:13.127Z'
id: SCEN-firm-edit-keeps-attests-statement
type: scenario
---
Given an agent whose edit lands in a symbol that implements a current firm requirement, when the pre-edit hook of any harness (or the commit gate's firm_edit_unreviewed finding) names that requirement, then the note quotes the requirement's whole current statement with its eight-digit version and says that keeps means the code after the edit does everything the statement says; and when the agent sends kb_review_firm_edit with verdict keeps and that version, the receipt is recorded. packages/agent-core/tests/decision-guard.test.ts, the harness hook tests and packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts exercise it. Assumes the requirement document is readable from the workspace (or the Git index for a staged review).
