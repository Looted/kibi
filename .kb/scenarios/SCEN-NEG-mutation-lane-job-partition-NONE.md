---
title: The main mutation lane does not leave a unit out of every CI job
status: active
tags:
  - ci
  - mutation
  - negative-path
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-20T06:32:40.361Z'
id: SCEN-NEG-mutation-lane-job-partition-NONE
type: scenario
---
Given a source file of a split package that no group lists and the last job does not take, or a unit dropped from the units the lane gates while a group still lists it, when the lane's job partition is checked, then the check fails.