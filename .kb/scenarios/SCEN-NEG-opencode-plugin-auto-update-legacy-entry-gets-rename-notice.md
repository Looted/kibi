---
title: An entry naming kibi-opencode gets no rename notice
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T14:48:19.537Z'
id: SCEN-NEG-opencode-plugin-auto-update-legacy-entry-gets-rename-notice
type: scenario
---
Given an entry that still names kibi-opencode, when the plugin starts, then no notice asks to replace it with @getkibi/opencode, which this requirement rejects.

This is the failure side of REQ-opencode-plugin-auto-update.