---
title: 'Refused: an untrusted project starts the server'
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:37:49.535Z'
text_ref: REQ-pi-mcp-server
tags:
  - negative-path
id: SCEN-NEG-pi-mcp-server
type: scenario
---
Given a project Pi does not trust whose kibi-mcp is registered anyway, the outcome is rejected and the hook test fails.