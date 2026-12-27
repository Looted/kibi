---
title: Only the Up sections of a tool file run
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-26T13:50:59.753Z'
id: SCEN-kibi-schema-migration-tool-files
type: scenario
---
Given a goose, dbmate or sql-migrate file with Up and Down sections, when the reader runs it, then the Down sections do not run.