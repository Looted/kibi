---
title: A query goal outside the allow list must not run
status: active
tags:
  - negative-path
  - engine
  - security
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:30.724Z'
expects: rejection
id: SCEN-NEG-engine-query-goal-allow-list
type: scenario
---
Given a daemon that would run a wrapped goal outside the allow list, when a socket client sends such a goal, the result is rejected: every such goal has to be refused.