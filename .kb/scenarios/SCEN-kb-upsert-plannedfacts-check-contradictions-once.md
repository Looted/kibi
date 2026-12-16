---
title: A kb_upsert batch of two facts that conflict with each other is checked once over the whole batch.
status: active
priority: must
expects: success
tags:
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-16T14:11:52.349Z'
id: SCEN-kb-upsert-plannedfacts-check-contradictions-once
type: scenario
---
Given a batch whose planned fact contradicts a requirement it is written with, when kb_upsert writes it, then the one contradiction check sees every fact and the payload together and refuses the batch before any of them is written.