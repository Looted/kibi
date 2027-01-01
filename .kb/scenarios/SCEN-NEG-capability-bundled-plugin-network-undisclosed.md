---
title: A bundled plugin that hides its network use is rejected
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-30T19:32:14.512Z'
id: SCEN-NEG-capability-bundled-plugin-network-undisclosed
type: scenario
---
Given a bundled plugin that downloads files, when its provider stamp says no network or its documentation does not say that it downloads, then the check of its disclosure fails.