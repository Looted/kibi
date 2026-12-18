---
title: A command on a frozen engine ends with ENGINE_UNRESPONSIVE within five seconds
status: active
expects: success
tags:
  - engine
origin:
  kind: agent
  recorded_at: '2026-12-18T14:00:56.447Z'
id: SCEN-engine-unresponsive-reported
type: scenario
---
Given an engine that accepts the connection but never answers, when the person runs a command that reads through it, the command ends within five seconds with ENGINE_UNRESPONSIVE naming the engine pid and kibi engine stop, while a long query on a live engine is never cut short.