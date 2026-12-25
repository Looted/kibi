---
title: A false missing-hooks notice from a second copy is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:15:35.098Z'
id: SCEN-rejects-v1-load-missing-hooks-notice
type: scenario
---
Given the v1 entry ran, when a second copy of the package does not see that, then the test fails.