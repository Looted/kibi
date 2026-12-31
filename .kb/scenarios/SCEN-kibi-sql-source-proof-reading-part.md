---
title: Only a part of an entry is never read
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:04.354Z'
id: SCEN-kibi-sql-source-proof-reading-part
type: scenario
---
Given a claim that names one migration of an entry, when a source proof reads it, then the other migrations of the entry run too.