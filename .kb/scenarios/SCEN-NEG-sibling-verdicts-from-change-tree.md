---
title: A verdict is judged by a tree other than the change's
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T06:22:04.789Z'
tags:
  - negative-path
  - commit-gate
  - sibling-rules
id: SCEN-NEG-sibling-verdicts-from-change-tree
type: scenario
---
Given a verdict file the commit adds, deletes or leaves stale, when the gate reads the working tree or the base in its place, the test assertions fail: the verdict is missed, or a moved symbol is not asked about.