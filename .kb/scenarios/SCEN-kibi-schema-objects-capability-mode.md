---
title: Another mode is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T21:37:43.559Z'
id: SCEN-kibi-schema-objects-capability-mode
type: scenario
---
Given a plugin entry that activates the capability in replace or shadow mode, when the host validates the configuration, then it is refused.