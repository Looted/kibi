---
title: A file:// entry gets the rename notice
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:16.608Z'
id: SCEN-NEG-opencode-plugin-auto-update-file-entry-gets-no-rename-notice
type: scenario
---
Given a file:// plugin entry, when the plugin starts, then it is told to replace kibi-opencode, which this requirement rejects.

This is the failure side of REQ-opencode-plugin-auto-update.