---
title: A write drops what was memoized before it
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-22T23:04:02.980Z'
tags:
  - negative-path
id: SCEN-NEG-core-entity-memo-retention
type: scenario
---
Given memoized entities, when the graph changes, then the memo drops them and the next lookup decodes the new data.