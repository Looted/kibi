---
title: A typed write is not forwarded
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-23T04:42:29.949Z'
id: SCEN-NEG-kibi-engine-rpc-forwarding
type: scenario
---
Given a running engine daemon, when a client calls save, retract_source, any other method that is not a typed read, or an unknown method, then the call is refused and nothing is written.