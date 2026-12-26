---
title: A kilo.json entry is found and only announced
status: active
origin:
  kind: agent
  recorded_at: '2026-12-25T01:42:21.262Z'
id: SCEN-opencode-kilo-plugin-entry
type: scenario
expects: success
---
Given kilo.json lists @getkibi/opencode and npm has a newer version, when auto-update runs, then it notifies the person and leaves OpenCode's cache alone.