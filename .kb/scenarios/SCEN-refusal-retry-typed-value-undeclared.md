---
title: A typed value without a valid value_type keeps the type its field names
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-30T05:47:51.535Z'
id: SCEN-refusal-retry-typed-value-undeclared
type: scenario
---
Given a property value fact holding value_int "365" with no value_type, when the write is refused, then its retry input has value_type int with value_int "365" kept, and the retry is marked not ready naming value_int.