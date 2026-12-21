---
title: CI runs every shipped host MCP launcher against the real workspace without silent skips
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-21T08:12:45.274Z'
id: SCEN-host-launchers-real-workspace-ci
type: scenario
---
Given a built Kibi repository workspace in CI, when the real-workspace host launcher contract test runs, every shipped host MCP launcher (antigravity, claude, codex, cursor, vibe, zcode) resolves the workspace project-local MCP server and returns the full kb_* tool list without skipping.