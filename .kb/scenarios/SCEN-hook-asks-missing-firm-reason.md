---
title: A hook asks for the reason a firm requirement lacks
status: active
expects: success
priority: must
tags:
  - reason
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-15T16:25:47.815Z'
id: SCEN-hook-asks-missing-firm-reason
type: scenario
---
Given a firm requirement that records no reason and code that implements it, when an agent reads or edits that code, then the hook that shows the requirement also asks the agent to record the reason if the person has given one. packages/agent-core/tests/read-context.test.ts, snippets.test.ts and decision-guard.test.ts exercise it.
