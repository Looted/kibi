---
title: An order that runs numbered files backwards is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T21:13:50.771Z'
id: SCEN-kibi-sql-source-proof-reading-order
type: scenario
---
Given the files patterns of an entry that run a larger number of a path before a smaller one, such as 10 before 2 or v10 before v2, in path order or as the patterns list them, when a source proof of format sql reads them, then it is refused and names the two files.