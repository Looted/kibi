---
title: A split subject area makes kibi check fail
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-26T08:22:36.037Z'
id: SCEN-NEG-kibi-subject-namespace-split
type: scenario
---
Given an area whose subjects are written both with and without the common prefix, when kibi check runs, then the split must not fail the check: it is reported as a non-blocking diagnostic only.