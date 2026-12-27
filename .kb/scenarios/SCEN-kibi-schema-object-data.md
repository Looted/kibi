---
title: Tables, columns and foreign keys are read as data
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T07:17:05.027Z'
id: SCEN-kibi-schema-object-data
type: scenario
---
Given migrations with tables, columns and foreign keys, when the reader runs them, then each comes with its table schema and name, column name, nullability, default and referenced table and columns.