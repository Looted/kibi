---
title: A command that waits on a frozen engine fails the test
status: active
expects: rejection
tags:
  - negative-path
  - engine
origin:
  kind: agent
  recorded_at: '2026-12-18T14:00:58.002Z'
id: SCEN-NEG-engine-unresponsive-reported
type: scenario
---
Given an engine that accepts the connection and never answers its handshake, when a command waits past five seconds or ends without naming the pid, the test's assertions on the elapsed time and the message fail.