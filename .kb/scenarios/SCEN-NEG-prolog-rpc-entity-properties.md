---
title: An entity that repeats a property is not refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-22T23:03:18.764Z'
tags:
  - negative-path
id: SCEN-NEG-prolog-rpc-entity-properties
type: scenario
---
Given an entity that carries one key more than once, when the RPC server writes it, then the request succeeds with a list instead of failing with a duplicate key error.