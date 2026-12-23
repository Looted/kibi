---
title: The CI jobs of the main mutation lane together mutate each unit once
status: active
tags:
  - ci
  - mutation
origin:
  kind: agent
  recorded_at: '2026-12-20T06:31:46.494Z'
id: SCEN-mutation-lane-job-partition
type: scenario
---
Given the units of the main Stryker lane (whole packages, source files of a package it splits, and kibi-cli modules) and the groups of units listed for its CI jobs, when each job's units are read, then every unit is in exactly one job, the last job takes the units no group lists, and the workflow matrix has one entry per job.