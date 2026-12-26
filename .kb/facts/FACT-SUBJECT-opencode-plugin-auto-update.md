---
title: OpenCode plugin auto-update
status: active
fact_kind: subject
subject_key: kibi.opencode.plugin_auto_update
canonical_key: opencode_plugin_auto_update
origin:
  kind: agent
  recorded_at: '2026-12-08T09:16:37.535Z'
id: FACT-SUBJECT-opencode-plugin-auto-update
type: fact
---
How the Kibi OpenCode plugin finds its own entry in opencode.json, checks npm for a newer release on the entry's channel, refreshes OpenCode's cached install, and tells entries that still name the legacy kibi-opencode package to move to @getkibi/opencode.