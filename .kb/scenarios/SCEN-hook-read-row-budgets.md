---
title: Read and search rows stay within per-event and per-session budgets, each requirement once
status: active
expects: success
priority: must
tags:
  - hooks
  - read-rows
origin:
  kind: agent
  recorded_at: '2026-11-25T14:28:17.451Z'
id: SCEN-hook-read-row-budgets
type: scenario
---
Given a session that already saw a requirement's row or its kb_query result, when the agent reads code that implements it again, then the hook adds no row for it and never exceeds 3 rows per event or 10 rows per session. Given a session whose 2,300 characters are spent, when the agent reads a whole file whose symbol implements two requirements not shown yet, one of them with rests_on, then both rows are shown within the event's limits, the one with rests_on first, without a hint or busy-file line. packages/agent-core/tests/read-context.test.ts exercises it.
