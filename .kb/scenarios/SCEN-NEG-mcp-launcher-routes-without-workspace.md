---
title: A value REQ-mcp-launcher-routes-without-workspace forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-15T09:10:00.000Z'
id: SCEN-NEG-mcp-launcher-routes-without-workspace
type: scenario
---
Given a launcher that found no workspace, when it lists no tools, answers a call that names no workspaceRoot from some other workspace, or runs a call outside the workspace its workspaceRoot names, then that behavior is rejected: the call is refused with an answer that asks for workspaceRoot, and a directory no Kibi project owns is refused rather than answered from another workspace. packages/antigravity/tests/workspace-routing.test.ts and packages/mcp/tests/server/workspace-router-unattached.test.ts exercise it.
