---
title: A trusted project gets its own Kibi server
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T02:37:41.830Z'
id: SCEN-pi-mcp-server
type: scenario
---
Given a trusted Kibi workspace with @getkibi/mcp installed, when a Pi session starts, then the server registered with Pi is the project's own kibi-mcp; an untrusted project registers none and the agent is pointed at the CLI.