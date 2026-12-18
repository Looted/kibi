---
title: an installed OpenCode
status: active
expects: success
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T17:12:11.012Z'
id: SCEN-doctor-host-plugin-versions
type: scenario
---
Given an installed OpenCode, Codex or Cursor plugin, when kibi doctor runs, the Host plugins check compares its version with the CLI version and names the hosts it does not check.
