---
title: Flyway names out of order are refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-26T13:51:08.633Z'
id: SCEN-kibi-schema-migration-tool-files-flyway
type: scenario
---
Given Flyway names that path order would run out of Flyway's order, such as version 10 before version 2, when the reader runs them, then the read fails.