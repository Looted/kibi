---
title: A quarantined source is neither silent nor a failed exit
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:51.273Z'
id: SCEN-NEG-kibi-sync-names-quarantine-SILENT-OR-FAILING
type: scenario
---
Given a quarantined source, when kibi sync publishes, then a sync that exits nonzero or lists no code, message and fix for the source is wrong.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.