---
title: The OpenCode plugin misses an entry under kibi-opencode or @getkibi/opencode
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:18.069Z'
id: SCEN-NEG-opencode-plugin-auto-update-finds-entry-under-either-name
type: scenario
---
Given an OpenCode config that names kibi-opencode, when the plugin looks for its entry, then it finds none, which this requirement rejects.

This is the failure side of REQ-opencode-plugin-auto-update.