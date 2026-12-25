---
title: A Kibi call without a project is left unrouted
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T01:57:05.812Z'
id: SCEN-NEG-openclaw-routes-to-session-project
type: scenario
---
A Kibi call without workspaceRoot, made after the session touched a project, reaches the server without that project.