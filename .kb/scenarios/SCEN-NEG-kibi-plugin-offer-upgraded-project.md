---
title: An answered plugin offer is not shown again
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T01:12:01.878Z'
id: SCEN-NEG-kibi-plugin-offer-upgraded-project
type: scenario
---
Given the person declined @getkibi/plugin-ui in package.json kibi.declinedPlugins, when kibi status, kibi doctor, a session start or MCP initialize run, then none of them names the plugin.
