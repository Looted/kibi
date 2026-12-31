---
title: Migrations that do not run decide no proof
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:05:10.152Z'
id: SCEN-kibi-sql-source-proofs-not-run
type: scenario
---
Given migrations that the database refuses, when a source proof reads them, then the proof is refused with the file and the database message.