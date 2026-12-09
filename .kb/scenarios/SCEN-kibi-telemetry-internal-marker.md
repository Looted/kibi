---
title: A telemetry event says whether its run is internal usage
status: active
priority: should
tags:
  - telemetry
  - agent-core
  - cli
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:23.235Z'
id: SCEN-kibi-telemetry-internal-marker
type: scenario
---
Given telemetry is on and KIBI_TELEMETRY_INTERNAL is 1
When a CLI command runs and its event is queued
Then the event carries internal true, and package, interface and operation are as without the variable.

Given telemetry is on and KIBI_TELEMETRY_INTERNAL is unset or 0
When a CLI command runs and its event is queued
Then the event carries internal false.

The same holds for hook events and for every host, because the property is set where the shared event fields are built. packages/cli/tests/usage-telemetry-e2e.test.ts "KIBI_TELEMETRY_INTERNAL marks the queued event as internal usage and nothing else changes" exercises it with the real binary; packages/agent-core/tests/usage-telemetry-contract.test.ts covers the accepted values, hook events and independence from the host.