---
title: The event carries no path or message
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-14T11:14:05.824Z'
id: SCEN-NEG-kibi-sync-telemetry-quarantine-PATH-LEAK
type: scenario
---
Given a sync that quarantined a source, when its usage event is sent, then no source path and no error message are in the event.

packages/agent-core/tests/telemetry-signals.test.ts, packages/cli/tests/usage-telemetry.test.ts exercise it.