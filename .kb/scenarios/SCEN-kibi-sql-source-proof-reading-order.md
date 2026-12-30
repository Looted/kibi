---
title: An order neither the names nor the entry settle is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T06:53:59.884Z'
id: SCEN-kibi-sql-source-proof-reading-order
type: scenario
---
Given two migration files of which a files pattern that is not one literal path matched one, and which the entry runs against natural order (folder by folder, digit runs as numbers, a name or version that starts another first), when a source proof of format sql reads them, then it is refused and names the two files. Files the entry each names by their own path run in the order listed.