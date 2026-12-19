---
title: A value REQ-one-host-event-script-run-against forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-17T17:12:18.820Z'
id: SCEN-NEG-host-matrix-event-script
type: scenario
---
Given a host that lacks an event, when the matrix runs, the gap comes from the capability table and is not skipped silently.
