---
title: The engine socket refuses a goal that reaches past the allow list
status: active
tags:
  - engine
  - security
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:20.488Z'
expects: success
id: SCEN-engine-query-goal-allow-list
type: scenario
---
Given an engine daemon serving a workspace, when a socket client sends its query method a goal that wraps a predicate outside the allow list, or an unbound variable, in a meta-predicate or closure, the daemon refuses the goal and runs nothing.