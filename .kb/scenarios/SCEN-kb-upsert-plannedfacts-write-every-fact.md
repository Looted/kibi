---
title: A kb_upsert with a planned fact and a payload writes both, and the same call with a payload that links a missing target writes neither.
status: active
priority: must
expects: success
tags:
  - upsert
origin:
  kind: agent
  recorded_at: '2026-12-16T14:11:33.233Z'
id: SCEN-kb-upsert-plannedfacts-write-every-fact
type: scenario
---
Given a planned fact and a requirement payload, when kb_upsert writes them, then both authored files and both stored entities exist. Given the same batch with a payload that links a target that does not exist, then the call is refused and no fact file, no stored entity and no pending-source receipt is left behind.