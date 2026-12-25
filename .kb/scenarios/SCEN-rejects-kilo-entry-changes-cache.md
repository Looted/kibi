---
title: Changing OpenCode's cache for a Kilo entry is refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-25T02:16:15.792Z'
id: SCEN-rejects-kilo-entry-changes-cache
type: scenario
---
Given a Kilo entry and a newer version, when auto-update invalidates or installs in OpenCode's cache, then the test fails.