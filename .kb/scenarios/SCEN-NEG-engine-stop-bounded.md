---
title: An engine stop that waits on an unresponsive engine, or blames the runtime directory for an orphan, fails the test
status: active
expects: rejection
tags:
  - negative-path
  - engine
origin:
  kind: agent
  recorded_at: '2026-12-17T01:55:38.649Z'
id: SCEN-NEG-engine-stop-bounded
type: scenario
---
Given an engine that never answers its stop request, when a stop waits past five seconds or names another runtime directory as the holder of the orphaned swipl, the test's assertions on the elapsed time and the message fail.