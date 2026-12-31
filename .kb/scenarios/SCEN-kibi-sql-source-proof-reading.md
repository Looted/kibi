---
title: A claim over some migrations reads their whole entry
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-29T05:05:58.832Z'
id: SCEN-kibi-sql-source-proof-reading
type: scenario
---
Given a kibi.schemas entry that covers the files of a claim, when a source proof reads them, then all the migrations of the entry run and a table outside public is named with its schema.