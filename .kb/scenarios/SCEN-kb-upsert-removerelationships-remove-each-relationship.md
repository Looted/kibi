---
title: A kb_upsert that names a relationship in removeRelationships removes it from the store, the shard and the authored document.
status: active
priority: must
expects: success
tags:
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-16T14:12:09.666Z'
id: SCEN-kb-upsert-removerelationships-remove-each-relationship
type: scenario
---
Given a stored relationship written in a relationship shard and an authored document, when kb_upsert names it in removeRelationships, then the store no longer holds the edge, the shard no longer lists it and the authored document no longer names it, and a later sync does not bring it back.