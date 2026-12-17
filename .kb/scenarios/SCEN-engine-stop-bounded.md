---
title: kibi engine stop gives up on an unresponsive engine after five seconds and names an orphaned swipl as such
status: active
expects: success
tags:
  - engine
origin:
  kind: agent
  recorded_at: '2026-12-17T01:55:37.355Z'
id: SCEN-engine-stop-bounded
type: scenario
---
Given an engine that never answers its stop request, and a stopped engine whose SWI-Prolog process outlives it, when the person runs kibi engine stop, the command ends with ENGINE_STOP_TIMEOUT within five seconds and reports the orphaned process by its pid, not as another runtime directory.