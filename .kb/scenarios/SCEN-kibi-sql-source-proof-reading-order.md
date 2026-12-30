---
title: An order against what the file names state is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T08:33:57.091Z'
id: SCEN-kibi-sql-source-proof-reading-order
type: scenario
---
Given two migration files whose paths, where they first differ (folder by folder, digit runs as numbers), differ in a run of digits or have one name starting the other (version 1.0 before 1.0.1), and which the entry runs the other way round without listing both by their own paths, when a source proof of format sql reads them, then it is refused and names the two files. Where the names say nothing, the order of the patterns states the order, and within one glob the path order. Files the entry each names by their own path run in the order listed.