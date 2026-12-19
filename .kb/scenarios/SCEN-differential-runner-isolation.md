---
title: Scenario output does not depend on the host
status: active
origin:
  kind: agent
  recorded_at: '2026-12-18T15:29:40.805Z'
id: SCEN-differential-runner-isolation
type: scenario
---
Given two runs of one scenario on hosts with different locales, home directories and run paths, when the runner normalises their output, then the transcripts are equal; given a program that outlives its timeout, it is killed and the run records that it timed out.
