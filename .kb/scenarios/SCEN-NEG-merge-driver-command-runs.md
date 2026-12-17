---
title: kibi hooks install sets a driver command that does not run, or doctor stays silent about one
status: active
expects: rejection
tags:
  - negative-path
  - hooks
  - doctor
  - merge-driver
origin:
  kind: agent
  recorded_at: '2026-12-17T02:01:51.746Z'
id: SCEN-NEG-merge-driver-command-runs
type: scenario
---
Given a configured driver whose command does not run from the repository root, when hooks install keeps setting it or doctor reports nothing, the tests' assertions on the setting and the report fail.