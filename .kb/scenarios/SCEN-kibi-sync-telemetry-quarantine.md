---
title: The sync usage event counts and classifies quarantined sources
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-14T11:14:04.423Z'
id: SCEN-kibi-sync-telemetry-quarantine
type: scenario
---
Given a sync that quarantined sources, when its usage event is sent, then it carries quarantine_count, capped at 100, and quarantine_category, one error code from the closed set or mixed.

packages/agent-core/tests/telemetry-signals.test.ts, packages/cli/tests/usage-telemetry.test.ts exercise it.