---
title: A refused write's retry keeps or names every value sent
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T11:14:55.939Z'
tags:
  - mcp
  - cli
  - agent-writes
id: SCEN-retry-keeps-or-names-values
type: scenario
---
A refused write carrying values the schema does not take returns them in the retry, or names each one it leaves out.