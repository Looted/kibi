---
title: A workspace fault stops the whole sync
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:14:01.590Z'
id: SCEN-kibi-sync-workspace-faults
type: scenario
---
Given a healthy source beside an unresolved Git conflict or a pending-source receipt that escapes the workspace, when kibi sync runs, then it fails with that error and publishes nothing.

packages/cli/tests/commands/sync-workspace-faults.test.ts exercises it.