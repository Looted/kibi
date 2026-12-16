---
title: A supersede plan is applied with every write or with none of them.
status: active
priority: must
expects: success
tags:
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:44.847Z'
id: SCEN-kibi-supersede-apply-every-write-plan
type: scenario
---
Given a supersede plan, when it is applied, then the new requirement, the closed old one, the moved links and the rewritten shards and manifest are all written. Given a write that fails part way, or a store commit the engine refuses, then the store, the relationship shards and the files are as they were and the journal is rolled back.