---
title: Column data that lacks a field is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T07:17:09.406Z'
id: SCEN-kibi-schema-object-data-incomplete
type: scenario
---
Given a snapshot whose column data lacks whether it has a default, when the host validates it, then it is refused.