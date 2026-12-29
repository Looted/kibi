---
title: Path order that reads numbers backwards is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T21:13:50.771Z'
id: SCEN-kibi-sql-source-proof-reading-order
type: scenario
---
Given one files pattern of an entry whose matches in path order run a higher number before a lower one, such as 10 before 2, when a source proof of format sql reads them, then it is refused and names the two files.