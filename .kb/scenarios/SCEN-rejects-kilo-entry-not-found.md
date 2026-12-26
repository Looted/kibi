---
title: Missing a kilo.json entry is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:15:56.267Z'
id: SCEN-rejects-kilo-entry-not-found
type: scenario
---
Given kilo.json lists the plugin, when auto-update reports no entry, then the test fails.