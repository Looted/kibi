---
title: A shipped host MCP launcher failing resolution or silently skipping fails the CI contract test
status: active
expects: rejection
tags:
  - negative-path
  - ci
origin:
  kind: agent
  recorded_at: '2026-12-21T11:36:41.936Z'
id: SCEN-NEG-host-launchers-real-workspace-ci
type: scenario
---
Given any shipped host MCP launcher that fails to resolve @getkibi/mcp against the real workspace or attempts to silently skip when prerequisites are missing under CI=true, the contract test fails rather than passing with zero tools or skipping.