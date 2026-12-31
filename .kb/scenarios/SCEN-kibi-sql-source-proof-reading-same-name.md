---
title: Tables of one name in two schemas stay apart
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:20.072Z'
id: SCEN-kibi-sql-source-proof-reading-same-name
type: scenario
---
Given tables of one name in public and another schema, when a claim names the public table only, then the other table does not satisfy it.