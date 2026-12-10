---
title: An ordinary run is never marked internal and an internal run never goes unmarked
status: active
expects: rejection
tags:
  - negative-path
  - telemetry
origin:
  kind: agent
  recorded_at: '2026-12-09T17:03:24.562Z'
id: SCEN-NEG-kibi-telemetry-internal-marker-unset-sent-internal
type: scenario
---
Given a run without KIBI_TELEMETRY_INTERNAL, or with a value that is not a true one such as 0, maybe or an empty string, when its telemetry event is queued, then the event carries internal false, and Kibi rejects an event that carries internal true for such a run. Given a run with KIBI_TELEMETRY_INTERNAL=1, Kibi likewise rejects an event that carries internal false.

This is the failure side of the rule: a wrongly marked ordinary run would be hidden from usage figures, and an unmarked internal run would count as usage. packages/cli/tests/usage-telemetry-e2e.test.ts "KIBI_TELEMETRY_INTERNAL marks the queued event as internal usage and nothing else changes" checks the 1, unset and 0 runs, and packages/agent-core/tests/usage-telemetry-contract.test.ts checks the other values.
