---
title: A .sql file that no entry runs or excludes refuses a SQL proof
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T06:22:55.606Z'
id: SCEN-kibi-sql-source-proof-reading-folders
type: scenario
---
Given a .sql file of the workspace that no kibi.schemas entry runs and no exclude names, wherever it lies, when a source proof of format sql reads, then it is refused and the file is listed as a pattern for an entry's files or exclude.