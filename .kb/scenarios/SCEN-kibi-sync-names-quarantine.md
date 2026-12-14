---
title: Sync lists each quarantined source and exits 0
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:49.700Z'
id: SCEN-kibi-sync-names-quarantine
type: scenario
---
Given a quarantined source, when kibi sync publishes, then it lists the source with its error code, its message and the command or edit that fixes it, exits 0, and its JSON result carries the quarantined list and count.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.