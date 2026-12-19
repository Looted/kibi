---
title: 'Scenario: kb_query keeps the error underneath and passes coded errors through'
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:18:31.731Z'
tags:
  - kb-refusal
id: SCEN-kb-query-keep-error
type: scenario
---
Given a kb_query call that fails because the query engine throws, when the operation reports it, then the failure carries the thrown error as its cause; and given a refusal or other coded error, then it reaches the caller unchanged with its code.