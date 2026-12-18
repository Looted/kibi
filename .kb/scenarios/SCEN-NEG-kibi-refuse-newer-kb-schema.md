---
title: Kibi reads part of a newer knowledge base or quarantines what it cannot parse
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-18T12:38:51.448Z'
id: SCEN-NEG-kibi-refuse-newer-kb-schema
type: scenario
---
Given a knowledge base whose manifest records a newer schema, when a command, tool or hook would read part of it, or sync would quarantine a record it cannot parse, then Kibi refuses that outcome: it stops with the upgrade message before reading or writing the knowledge base. documentation/tests/e2e/packed/kb-schema-newer-refused.test.ts exercises it.