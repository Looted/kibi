---
title: A source that still fails stays quarantined
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:57.342Z'
id: SCEN-NEG-kibi-quarantine-lifts-on-fix-STILL-BROKEN
type: scenario
---
Given a quarantined source whose bytes did not change, when kibi sync runs, then the source stays quarantined with the same code.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.