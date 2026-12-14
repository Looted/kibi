---
title: Dropping what a superseded requirement rested on with the person's words quoted is accepted
status: active
expects: success
priority: must
tags:
  - supersession
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-09T12:02:45.577Z'
id: SCEN-rests-on-drop-needs-cited-words
type: scenario
---
Given REQ-seat-cap resting on 'Only one warehouse ships orders for now', when an agent upserts REQ-seat-cap-60 superseding it with rests_on [] and an origin.ref quoting the person saying that only one warehouse shipping orders is no longer true, then the write is stored without that assumption and its warning and nextActions say it was left out on those words. A partial rests_on that keeps the stopgap inside one of its entries needs no quote. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.