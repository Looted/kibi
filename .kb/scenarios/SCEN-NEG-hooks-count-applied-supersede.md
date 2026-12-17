---
title: A host's hook ignores an applied kb_supersede or counts a plan-only call as a KB write
status: active
expects: rejection
tags:
  - negative-path
  - hooks
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:40.983Z'
id: SCEN-NEG-hooks-count-applied-supersede
type: scenario
---
Given a session with an applied kb_supersede and a plan-only call, when a hook counts the plan-only call or misses the applied one, the test's assertions on the recorded writes fail.