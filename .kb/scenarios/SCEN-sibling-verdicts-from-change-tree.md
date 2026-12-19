---
title: A verdict the change adds, moves or leaves stale is judged as the change leaves it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-19T06:22:02.692Z'
tags:
  - commit-gate
  - sibling-rules
id: SCEN-sibling-verdicts-from-change-tree
type: scenario
---
Given a commit that adds a verdict file, moves the symbol a verdict was recorded for, or restates a sibling the verdicts were recorded against, when the gate or the range check runs, the verdicts of the staged index tree (or the head revision) are judged against the statements and code of that same tree, and the moved symbol is asked about even when its old verdict files are gone.