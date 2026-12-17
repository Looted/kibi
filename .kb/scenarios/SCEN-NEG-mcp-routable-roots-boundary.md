---
title: A workspace-less server starts the project-local kibi-mcp of a directory the client never opened
status: active
expects: rejection
tags:
  - negative-path
  - mcp
  - routing
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:22.831Z'
id: SCEN-NEG-mcp-routable-roots-boundary
type: scenario
---
Given a call naming a directory outside the client's roots and the allowlist, when the server starts that directory's own kibi-mcp, the test's assertion that only the server's own kibi-mcp ran fails.