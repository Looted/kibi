---
title: A batch is checked fact by fact so a contradiction between its own members passes
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T14:11:54.010Z'
id: SCEN-NEG-kb-upsert-plannedfacts-check-contradictions-once-JOINT
type: scenario
---
Given a batch whose members only conflict with each other, checking each member alone would let it through. packages/cli/tests/consumer/batch-upsert-atomic.test.ts and planned-facts-what-if.test.ts check that the joint preview refuses it.