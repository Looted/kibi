---
title: A relationship into a quarantined source is counted once
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:58.607Z'
id: SCEN-kibi-quarantine-relationships
type: scenario
---
Given a relationship whose endpoint a quarantined source declares, when kibi sync and kibi check run, then the relationship is not asserted and the quarantine finding counts it.

packages/cli/tests/commands/sync-quarantine.test.ts, packages/cli/tests/commands/sync/quarantine.test.ts exercise it.