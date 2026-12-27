---
title: Migrations are run and their objects read back
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T07:16:31.403Z'
id: SCEN-kibi-schema-object-snapshot
type: scenario
---
Given ordered migrations, when the reader runs them, then it names the objects they leave behind, without a network connection and without keeping anything for the next run.