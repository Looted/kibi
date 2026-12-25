---
title: 'Refused: the plugin fetches a server instead of starting the installed one'
status: active
tags:
  - negative-path
text_ref: REQ-agent-plugin-mcp-project-server
origin:
  kind: agent
  recorded_at: '2026-12-25T09:33:31.318Z'
id: SCEN-NEG-agent-plugin-mcp-project-server
type: scenario
expects: rejection
---
Given a plugin launcher that reaches for npx or a download instead of the server installed in the Kibi workspace, the outcome is rejected and the launcher test fails.