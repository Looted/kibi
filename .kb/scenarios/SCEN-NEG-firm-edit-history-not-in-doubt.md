---
title: 'Not in doubt, no history line: rejected'
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T20:18:50.927Z'
id: SCEN-NEG-firm-edit-history-not-in-doubt
type: scenario
---
Given a firm requirement that is not in doubt, and a file implementing it whose last commit came before the requirement was recorded with no later commit changing it, a firm-edit note that shows only the statement, with no line giving the file's history, is rejected. packages/agent-core/tests/decision-guard.test.ts (code history of a requirement that is not in doubt) exercises it.