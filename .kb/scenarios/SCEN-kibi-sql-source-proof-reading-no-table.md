---
title: A schema without a table is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:14.891Z'
id: SCEN-kibi-sql-source-proof-reading-no-table
type: scenario
---
Given migrations that leave no table, when a source proof reads them, then it is refused.