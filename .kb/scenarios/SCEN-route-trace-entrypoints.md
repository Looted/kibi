---
title: An entrypoint records its route when tracing is on
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-19T03:06:56.870Z'
id: SCEN-route-trace-entrypoints
type: scenario
---
Given KIBI_ROUTE_TRACE names a directory, when the CLI binary starts, an MCP tool is called or a host hook runner or the OpenCode plugin handles an event, one JSON line with the route kind, the name and the process id is appended to a file of that process in the directory.

agent-core, mcp, cli, the five hook runner packages and opencode each have a route-trace test.