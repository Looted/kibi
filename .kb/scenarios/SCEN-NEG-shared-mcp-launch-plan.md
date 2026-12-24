---
title: A server is planned without opt-in or from outside the project
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:52.041Z'
id: SCEN-NEG-shared-mcp-launch-plan
type: scenario
---
The workspace has no `.kb/manifest.json`, or only an installation outside the project exists; a plan there would start a Kibi server the project never adopted or installed.