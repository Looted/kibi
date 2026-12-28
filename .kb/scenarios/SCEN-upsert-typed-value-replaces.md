---
title: A fact update replaces a typed value of another type
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-24T08:53:20.728Z'
id: SCEN-upsert-typed-value-replaces
type: scenario
---
A fact stored with value_bool and updated with value_int only is written with value_type int and value_int, and no value_bool.