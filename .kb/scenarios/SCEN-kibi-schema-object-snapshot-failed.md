---
title: A migration that does not run fails the read
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:40.328Z'
id: SCEN-kibi-schema-object-snapshot-failed
type: scenario
---
Given a migration that the database refuses, when the reader runs it, then it reports the file and the database message and returns no objects.