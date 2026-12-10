---
title: A requirement linked to code adds no configuration note
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-09T22:46:08.641Z'
id: SCEN-NEG-record-config-links-name-readers
type: scenario
---
Given a requirement that is also linked to a symbol outside configuration files, or linked to none, when kb_record or kb_upsert writes it, then the result adds no such note and no such action. packages/cli/tests/operations-mutation/mutation/config-links.test.ts exercises it.
