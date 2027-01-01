---
title: A workspace commit is never sent as the build commit
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T02:13:41.876Z'
id: SCEN-NEG-usage-telemetry-event-carry-build-commit
type: scenario
---
Given an unpacked Kibi installed inside a Git workspace, when it records a usage telemetry event, then the workspace commit is not produced as build_commit: the value is null. pack-build-commit-e2e.test.ts exercises it.