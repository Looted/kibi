---
title: A migration that asks for a connection fails
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:35.775Z'
id: SCEN-kibi-schema-object-snapshot-connection
type: scenario
---
Given a migration that creates a subscription to another server, when the reader runs it, then the read fails and no connection is opened.