---
title: The main mutation lane does not list a unit in two CI jobs
status: active
tags:
  - ci
  - mutation
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-20T06:31:47.968Z'
id: SCEN-NEG-mutation-lane-job-partition-TWICE
type: scenario
---
Given a unit that two job groups list, when the lane's job partition is checked, then the check fails.