---
title: The workspace owns its files by any path and nothing below a nested boundary
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-23T22:50:14.657Z'
id: SCEN-shared-workspace-ownership
type: scenario
---
A hook asks about a file through a symlinked root or directory; the path resolves into the workspace and is named relative to its root.