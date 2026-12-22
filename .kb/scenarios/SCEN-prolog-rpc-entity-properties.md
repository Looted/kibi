---
title: An entity with several links of one type is returned with every target
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T23:03:16.674Z'
tags: []
id: SCEN-prolog-rpc-entity-properties
type: scenario
---
Given a requirement with two specified_by links and one verified_by link, when the RPC server returns it, then each relationship property lists every target id.