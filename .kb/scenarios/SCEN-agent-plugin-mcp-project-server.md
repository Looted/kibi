---
title: The plugin starts the project's installed server
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T09:33:28.772Z'
id: SCEN-agent-plugin-mcp-project-server
type: scenario
expects: success
---
Given a Kibi workspace with @getkibi/mcp installed, when a client starts the portable Agent Plugin's MCP server in the plugin's own folder, then the server that answers is the workspace's installed one and no package is downloaded.