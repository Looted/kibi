---
title: A renamed symbol pairs with its predecessor and carries its verdicts
status: active
expects: success
tags:
  - commit-gate
  - sibling-rules
origin:
  kind: agent
  recorded_at: '2026-12-22T01:25:09.118Z'
id: SCEN-sibling-rules-rename-pairing-confirmed
type: scenario
---
When a symbol is renamed or moved and its declaration matches its predecessor after swapping the renamed identifiers, the commit gate pairs it with its predecessor so existing links are not treated as new code and existing sibling-rule verdicts carry forward.