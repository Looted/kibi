---
title: A blocked relationship is not also a dangling or parity finding
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:14:00.111Z'
id: SCEN-NEG-kibi-quarantine-relationships-DUPLICATE-FINDINGS
type: scenario
---
Given a relationship whose endpoint a quarantined source declares, when kibi check runs, then it does not also report no-dangling-refs or source-relationship-parity findings for that relationship.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.