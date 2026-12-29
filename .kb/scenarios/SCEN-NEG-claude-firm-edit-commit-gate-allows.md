---
title: An unreviewed firm edit is not let into a commit
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T16:49:59.226Z'
id: SCEN-NEG-claude-firm-edit-commit-gate-allows
type: scenario
---
Given the hook only warned the agent about an edit of computeTotal, which implements a firm requirement, when the agent stages the edit without a current keeps receipt for computeTotal, with no open assumption covering it, and commits, then kibi check --staged reports firm_edit_unreviewed and blocks the commit. The warning never replaces the commit gate.