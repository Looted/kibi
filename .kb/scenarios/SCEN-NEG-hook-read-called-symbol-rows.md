---
title: A called symbol's requirement outside the budgets or the lines in view is not shown
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:35:23.478Z'
id: SCEN-NEG-hook-read-called-symbol-rows
type: scenario
---
Given a call outside the lines in view, a symbol the file defines itself, a name shorter than four characters, a retired requirement, a row already shown this session or one that does not fit the event or the session's characters, when the hook builds its rows, then it shows no row for that symbol. packages/agent-core/tests/read-context.test.ts exercises it.
