---
title: A packed Kibi names its build commit and an unpacked one sends null
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T01:59:44.073Z'
id: SCEN-usage-telemetry-event-carry-build-commit
type: scenario
---
Given a Kibi package whose manifest was stamped while packing from a Git checkout, when it records a usage telemetry event, then the event carries that commit as build_commit; given an unstamped or foreign manifest, build_commit is null, and the workspace repository is not read. usage-telemetry.test.ts and pack-packages-cli.coverage.test.ts exercise it.