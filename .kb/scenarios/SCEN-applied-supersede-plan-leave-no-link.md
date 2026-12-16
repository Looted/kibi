---
title: After a supersede is applied no symbol, scenario or test links to the old requirement except a link named in keep.
status: active
priority: must
expects: success
tags:
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:27.679Z'
id: SCEN-applied-supersede-plan-leave-no-link
type: scenario
---
Given a requirement implemented by a symbol, specified by a scenario and verified by a test, when its supersede plan is applied, then each of those links points at the new requirement, the shards, the symbol manifest and the authored documents no longer name the old one, and a link the input names in keep is the only one left.