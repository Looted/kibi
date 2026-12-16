---
title: A batch refused halfway leaves a fact written without its payload
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:11:35.100Z'
id: SCEN-NEG-kb-upsert-plannedfacts-write-every-fact-WRITE
type: scenario
---
Given a batch whose payload is refused after its planned fact was staged, when the call returns, a written fact with no payload would be the failure. packages/cli/tests/consumer/batch-upsert-atomic.test.ts checks that a refused batch writes nothing.