---
title: A second module instance sees the v1 mark
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:42:04.341Z'
id: SCEN-opencode-v1-load-across-copies
type: scenario
expects: success
---
Given the v1 entry marked itself loaded from one module instance, when another instance asks, then it answers loaded and the v2 setup prints no missing-hooks notice.