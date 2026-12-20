---
title: Tracing off or unwritable changes nothing
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T03:06:58.417Z'
tags:
  - negative-path
id: SCEN-NEG-route-trace-entrypoints
type: scenario
---
Given KIBI_ROUTE_TRACE is unset or empty, an entrypoint writes nothing; given the directory cannot be written, the route still runs.