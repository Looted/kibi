---
title: The staged gate projection reuse holds
status: active
expects: success
tags:
  - check
  - staged
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-18T16:59:12.764Z'
id: SCEN-staged-gate-project-non-symbol-knowledge
type: scenario
---
Given a valid projection cache and a staged change to one entity, the gate loads the snapshot and projects only that entity and each unchanged entity pointing at it; the store it gives holds what a fresh projection holds.