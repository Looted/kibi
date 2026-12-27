---
title: A file that ends inside a transaction is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:44.669Z'
id: SCEN-kibi-schema-object-snapshot-open-transaction
type: scenario
---
Given a file that begins a transaction and never ends it, when the reader runs it, then the read fails.