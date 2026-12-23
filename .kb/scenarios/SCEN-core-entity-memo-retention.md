---
title: A repeated pass over many entities is served from the memo
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T23:04:01.088Z'
tags: []
id: SCEN-core-entity-memo-retention
type: scenario
---
Given a store with several thousand entities, when every entity is looked up twice without a write in between, then the memo still holds each of them.