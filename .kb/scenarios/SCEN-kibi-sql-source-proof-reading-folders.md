---
title: An entry of one numbered folder among several is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T06:22:55.606Z'
id: SCEN-kibi-sql-source-proof-reading-folders
type: scenario
---
Given migrations laid out one numbered folder each and a kibi.schemas entry that runs only some of them, when a source proof reads them, then it is refused and names a file it left out. For files left out in a numbered neighbour or a subfolder, Kibi cannot tell migrations from other SQL, so the refusal gives both answers and neither as the default: add them to the entry, or, for a neighbour, give that database its own entry, and for a subfolder, exclude it. A file that another entry runs belongs to that database.