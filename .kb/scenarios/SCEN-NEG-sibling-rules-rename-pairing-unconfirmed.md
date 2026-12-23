---
title: A replacement function under an old or new name is judged as new code
status: active
expects: rejection
tags:
  - negative-path
  - commit-gate
  - sibling-rules
origin:
  kind: agent
  recorded_at: '2026-12-22T01:25:11.683Z'
id: SCEN-NEG-sibling-rules-rename-pairing-unconfirmed
type: scenario
---
When a removed function is replaced by a different body under the same or a new name, declaration-confirmed pairing rejects the match and the commit gate judges the replacement as new code requiring sibling-rule verdicts.