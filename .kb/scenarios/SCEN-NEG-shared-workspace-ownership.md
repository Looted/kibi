---
title: A file of another checkout counts as the workspace's own
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T22:50:16.251Z'
id: SCEN-NEG-shared-workspace-ownership
type: scenario
---
A path lies below a nested worktree, repository or Kibi workspace, or a symlink leads there or out of the workspace; calling it owned would count another checkout's edit.