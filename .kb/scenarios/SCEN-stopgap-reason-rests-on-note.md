---
title: A stopgap reason with nothing in rests_on is pointed at rests_on
status: active
expects: success
priority: should
tags:
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-08T17:21:18.187Z'
id: SCEN-stopgap-reason-rests-on-note
type: scenario
---
Given an agent upserts REQ-member-cap with the reason 'It is fine for now since nobody is on the enterprise plan.' and no rests_on, then the write warns, quoting that sentence, that it belongs in rests_on. When a later partial upsert sets rests_on, the warning is gone. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.