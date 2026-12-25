---
title: Routes to session project
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:55:48.263Z'
id: SCEN-openclaw-routes-to-session-project
type: scenario
expects: success
---
The agent reads a file of one project, then edits a file of another; each following Kibi call without workspaceRoot gets the project touched last, and a call that names its own keeps it.