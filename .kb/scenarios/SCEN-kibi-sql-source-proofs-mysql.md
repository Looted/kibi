---
title: A SQL source proof on MySQL is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:05:20.531Z'
id: SCEN-kibi-sql-source-proofs-mysql
type: scenario
---
Given a kibi.schemas entry with the MySQL dialect, when a source proof reads format sql, then it is refused.