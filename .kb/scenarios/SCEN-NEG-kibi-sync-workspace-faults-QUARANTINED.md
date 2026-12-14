---
title: A workspace fault is not quarantined
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:14:03.047Z'
id: SCEN-NEG-kibi-sync-workspace-faults-QUARANTINED
type: scenario
---
Given a workspace fault such as an escaping pending-source receipt, when kibi sync runs, then the fault is not turned into a quarantined source and the sync exits nonzero.

packages/cli/tests/commands/sync-workspace-faults.test.ts exercises it.